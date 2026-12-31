import {
  auditEvents,
  closedDraftChanges,
  closedDrafts,
  draftFiles,
  drafts,
  projectAssets,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AssetInUseError,
  AssetLimitError,
  expandCopies,
  pageAssetIds,
  SiteImageInUseError,
} from '@texivora/kernel';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { openDrafts } from './draft-records';
import { Execution } from './execution';
import { isInProject } from './ownership';
import { settingImages } from './page-settings';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import { SiteHeads } from './site-heads';
import { assetKey, Storage } from './storage';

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
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const applications = yield* Applications;
  const storage = yield* Storage;
  const execution = yield* Execution;
  const siteHeads = yield* SiteHeads;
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
            isNull(projectAssets.digest),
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
    const pages = yield* savedPages(
      projectId,
      // Copies show the images of their components' designs too.
      sql`(${mentions(assetId ?? '"assetId"')} OR ${mentions('"type":"component"')} OR ${mentions('"settings"')})`,
    ).pipe(Effect.provide(reads));
    const saved = yield* savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
    );

    return pages.map(({ document, ...page }) => ({
      ...page,
      assetIds: [
        ...pageAssetIds(expandCopies(document, saved.components.components)),
        ...settingImages(document),
      ],
    }));
  });

  // The names of the saved pages that show an image, for refusing its delete.
  const pagesShowing = Effect.fnUntraced(function* (
    projectId: string,
    assetId: string,
  ) {
    const pages = (yield* pageImages(projectId, assetId)).filter((page) =>
      page.assetIds.includes(assetId),
    );

    return pageNames(pages);
  });

  /**
   * The project's images, newest first, each with the saved pages that show
   * it, for anyone who can read the project.
   */
  const listAssets = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'workspace.viewProject');
    const [assets, pages] = yield* Effect.all([
      database.query(() =>
        db
          .select(assetColumns)
          .from(projectAssets)
          .where(
            and(
              eq(projectAssets.applicationId, projectId),
              isNull(projectAssets.deletedAt),
              isNull(projectAssets.digest),
            ),
          )
          .orderBy(desc(projectAssets.createdAt), desc(projectAssets.id)),
      ),
      pageImages(projectId),
    ]);

    // Each image with the saved pages that show it, as far as they see those.
    return assets.map((asset) => ({
      ...asset,
      usedOn: pages.flatMap(({ assetIds, hidden, ...page }) =>
        !hidden && assetIds.includes(asset.id) ? [page] : [],
      ),
    }));
  });

  /**
   * An image's stored bytes, for anyone who can read the project. One in a
   * draft is only for the person the draft is for, also once they discarded it.
   */
  const readAsset = Effect.fnUntraced(function* (
    projectId: string,
    assetId: string,
  ) {
    const actor = yield* Actor;
    yield* applications.requireApplication(projectId, 'workspace.viewProject');
    const [asset] = yield* database.query(() =>
      db
        .select({ key: projectAssets.key })
        .from(projectAssets)
        .where(activeAsset(projectId, assetId))
        .unionAll(
          db
            .select({ key: draftFiles.key })
            .from(draftFiles)
            .innerJoin(drafts, eq(drafts.id, draftFiles.draftId))
            .where(
              and(eq(draftFiles.id, assetId), openDrafts(actor.id, projectId)),
            ),
        )
        .unionAll(
          db
            .select({ key: draftFiles.key })
            .from(draftFiles)
            .where(
              and(
                eq(draftFiles.id, assetId),
                sql`EXISTS (SELECT 1 FROM ${closedDrafts} JOIN ${closedDraftChanges} ON ${closedDraftChanges.closedId} = ${closedDrafts.id} WHERE ${closedDrafts.applicationId} = ${projectId} AND ${closedDrafts.ownerId} = ${actor.id} AND ${closedDrafts.outcome} = 'discarded' AND ${closedDraftChanges.kind} = 'image' AND ${closedDraftChanges.resourceId} = ${assetId})`,
              ),
            ),
        ),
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
    const project = yield* applications.requireApplication(
      projectId,
      'editor.editImages',
    );

    if ((yield* activeCount(projectId)) >= maximumAssets) {
      return yield* Effect.fail(new AssetLimitError({ limit: maximumAssets }));
    }

    const id = crypto.randomUUID();
    const key = assetKey(projectId, id);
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
        sql`${isInProject(actor.id, projectId)} AND (SELECT count(*) FROM project_assets WHERE application_id = ${projectId} AND deleted_at IS NULL AND digest IS NULL) < ${maximumAssets}`,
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
    const project = yield* applications.requireApplication(
      projectId,
      'editor.editImages',
    );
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

    const user = (yield* siteHeads.imageUsers(projectId)).find(({ assetIds }) =>
      assetIds.includes(assetId),
    );

    if (user) {
      return yield* Effect.fail(
        new SiteImageInUseError({ plugin: user.plugin }),
      );
    }

    yield* database.commit(
      sql`${isInProject(actor.id, projectId)} AND EXISTS (SELECT 1 FROM project_assets WHERE id = ${assetId} AND application_id = ${projectId} AND deleted_at IS NULL)`,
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
