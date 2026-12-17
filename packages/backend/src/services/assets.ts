import {
  auditEvents,
  pageRevisions,
  projectAssets,
  projectPages,
  projectParts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AssetInUseError,
  AssetLimitError,
  expandCopies,
  pageAssetIds,
  pageDocument,
} from '@texivora/kernel';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';
import { savedComponents } from './saved-components';
import { Storage } from './storage';

/** The most images one project keeps in its library. */
export const maximumAssets = 500;

export type AssetUpload = {
  name: string;
  bytes: Uint8Array;
  contentType: string;
  width: number;
  height: number;
};

const assetColumns = {
  id: projectAssets.id,
  name: projectAssets.name,
  contentType: projectAssets.contentType,
  size: projectAssets.size,
  width: projectAssets.width,
  height: projectAssets.height,
  createdAt: projectAssets.createdAt,
};

function activeAsset(projectId: string, assetId: string) {
  return and(
    eq(projectAssets.id, assetId),
    eq(projectAssets.applicationId, projectId),
    isNull(projectAssets.deletedAt),
  );
}

const makeAssets = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const storage = yield* Storage;
  const execution = yield* Execution;
  const { db } = database;

  // How many images the project's library holds now.
  const activeCount = Effect.fnUntraced(function* (projectId: string) {
    const [row] = yield* database.query(() =>
      db
        .select({ total: count() })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            isNull(projectAssets.deletedAt),
          ),
        ),
    );

    return row?.total ?? 0;
  });

  // Removes stored bytes nothing refers to; a failure only leaves them.
  function removeBytes(key: string) {
    return storage
      .remove(key)
      .pipe(
        Effect.catchCause(() =>
          Effect.sync(() =>
            execution.logger.diagnostic('project_asset.cleanup_failed'),
          ),
        ),
      );
  }

  /**
   * The saved pages of the project, in any of its apps, with the images each
   * shows. Only pages that mention an image, or `assetId` when given, are
   * read.
   */
  const pageImages = Effect.fnUntraced(function* (
    projectId: string,
    assetId?: string,
  ) {
    const rows = yield* database.query(() =>
      db
        .select({
          pageId: projectPages.id,
          page: projectPages.name,
          app: projectParts.name,
          partId: projectPages.partId,
          // An archived app's pages still count, but their editor is closed.
          archived:
            sql<boolean>`${projectParts.archivedAt} IS NOT NULL`.mapWith(
              Boolean,
            ),
          document: pageRevisions.document,
        })
        .from(projectPages)
        .leftJoin(projectParts, eq(projectParts.id, projectPages.partId))
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
            // Copies show the images of their components' designs too.
            sql`(instr(${pageRevisions.document}, ${assetId ?? '"assetId"'}) > 0 OR instr(${pageRevisions.document}, '"type":"component"') > 0)`,
          ),
        )
        .orderBy(projectParts.name, projectPages.name),
    );

    const saved = yield* savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
    );

    return yield* Effect.forEach(rows, ({ document, partId, ...row }) =>
      parseInput(pageDocument, JSON.parse(document)).pipe(
        Effect.map((parsed) => ({
          ...row,
          // Pages from before projects had apps belong to its first Web
          // app, which shares the project's ID.
          partId: partId ?? projectId,
          assetIds: pageAssetIds(
            expandCopies(parsed, saved.components.components),
          ),
        })),
      ),
    );
  });

  // The names of the saved pages that show an image, for refusing its delete.
  const pagesShowing = Effect.fnUntraced(function* (
    projectId: string,
    assetId: string,
  ) {
    const pages = (yield* pageImages(projectId, assetId)).filter((page) =>
      page.assetIds.includes(assetId),
    );
    // Pages of different apps can share a name, so name the app when the
    // project has more than one.
    const apps = new Set(pages.map((page) => page.partId));

    return pages.map((page) =>
      apps.size > 1 && page.app ? `${page.app} / ${page.page}` : page.page,
    );
  });

  /**
   * The project's images, newest first, each with the saved pages that show
   * it, for anyone who can read the project.
   */
  const listAssets = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'read');
    const [assets, pages] = yield* Effect.all([
      database.query(() =>
        db
          .select(assetColumns)
          .from(projectAssets)
          .where(
            and(
              eq(projectAssets.applicationId, projectId),
              isNull(projectAssets.deletedAt),
            ),
          )
          .orderBy(desc(projectAssets.createdAt), desc(projectAssets.id)),
      ),
      pageImages(projectId),
    ]);

    // Each image with the saved pages that show it.
    return assets.map((asset) => ({
      ...asset,
      usedOn: pages.flatMap(({ assetIds, ...page }) =>
        assetIds.includes(asset.id) ? [page] : [],
      ),
    }));
  });

  /** An image's stored bytes, for anyone who can read the project. */
  const readAsset = Effect.fnUntraced(function* (
    projectId: string,
    assetId: string,
  ) {
    yield* applications.requireApplication(projectId, 'read');
    const [asset] = yield* database.query(() =>
      db
        .select({ key: projectAssets.key })
        .from(projectAssets)
        .where(activeAsset(projectId, assetId)),
    );

    return asset ? yield* storage.get(asset.key) : null;
  });

  /**
   * Stores an image in the project's library. Only the project's owner can.
   * The bytes are saved first and removed again if the record is not.
   */
  const uploadAsset = Effect.fnUntraced(function* (
    projectId: string,
    upload: AssetUpload,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');

    if ((yield* activeCount(projectId)) >= maximumAssets) {
      return yield* Effect.fail(new AssetLimitError({ limit: maximumAssets }));
    }

    const id = crypto.randomUUID();
    const key = `projects/${projectId}/assets/${id}`;
    const record = {
      id,
      applicationId: projectId,
      key,
      name: upload.name,
      contentType: upload.contentType,
      size: upload.bytes.byteLength,
      width: upload.width,
      height: upload.height,
      actorId: actor.id,
      createdAt: new Date(),
    };

    yield* storage.put(key, upload.bytes, upload.contentType);
    yield* database
      .commit(
        sql`${hasProjectPermission(actor.id, projectId, 'design')} AND (SELECT count(*) FROM project_assets WHERE application_id = ${projectId} AND deleted_at IS NULL) < ${maximumAssets}`,
        [
          db.insert(projectAssets).values(record),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'project_asset.uploaded',
            executionId: execution.id,
          }),
        ],
      )
      .pipe(
        Effect.onError(() => removeBytes(key)),
        // Ownership was checked above, so the guard failed on an upload
        // that took the last free place first.
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (error) =>
            Effect.flatMap(activeCount(projectId), (total) =>
              Effect.fail(
                total >= maximumAssets
                  ? new AssetLimitError({ limit: maximumAssets })
                  : error,
              ),
            ),
        ),
      );

    return {
      id,
      name: record.name,
      contentType: record.contentType,
      size: record.size,
      width: record.width,
      height: record.height,
      createdAt: record.createdAt,
    };
  });

  /**
   * Removes an image from the library. An image a saved page shows cannot
   * be removed. The record stays for audit; the bytes are removed after the
   * change commits, because published sites carry their own copies.
   */
  const deleteAsset = Effect.fnUntraced(function* (
    projectId: string,
    assetId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const [asset] = yield* database.query(() =>
      db
        .select({ key: projectAssets.key })
        .from(projectAssets)
        .where(activeAsset(projectId, assetId)),
    );

    if (!asset) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const pages = yield* pagesShowing(projectId, assetId);

    if (pages.length > 0) {
      return yield* Effect.fail(new AssetInUseError({ pages }));
    }

    yield* database.commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM project_assets WHERE id = ${assetId} AND application_id = ${projectId} AND deleted_at IS NULL)`,
      [
        db
          .update(projectAssets)
          .set({ deletedAt: new Date() })
          .where(activeAsset(projectId, assetId)),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'project_asset.deleted',
          executionId: execution.id,
        }),
      ],
    );
    yield* removeBytes(asset.key);

    return { deleted: true };
  });

  return { listAssets, readAsset, uploadAsset, deleteAsset };
});

export class Assets extends Context.Service<Assets>()(
  '@texivora/backend/Assets',
  { make: makeAssets },
) {
  static layer = Layer.effect(Assets, Assets.make);
}
