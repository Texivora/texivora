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
  SiteImageInUseError,
} from '@texivora/kernel';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import {
  type AssetUse,
  type FoundUse,
  itemUsesAsset,
  namesOfUses,
  releaseUses,
  savedAssetUses,
  withSiteUses,
} from './asset-uses';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { openDrafts } from './draft-records';
import { Execution } from './execution';
import { IncludedServers } from './included-servers';
import { isInProject } from './ownership';
import { SiteHeads } from './site-heads';
import { SiteStorage } from './site-storage';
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
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, yield* Checkpoint),
    Context.add(SiteHeads, yield* SiteHeads),
    Context.add(SiteStorage, yield* SiteStorage),
    Context.add(IncludedServers, yield* IncludedServers),
  );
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
   * The project's images, newest first, each with where it is used, for anyone
   * who can read the project. They only learn that it is also used somewhere
   * they can't see, and whether everything that can use it was looked at.
   */
  const listAssets = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'workspace.viewProject');
    const [assets, saved] = yield* Effect.all([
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
      savedAssetUses(projectId),
    ]);

    // A plugin or the storage of sites that can't answer keeps nobody from the
    // library, as long as it says so.
    function unlessUnknown<E, R>(uses: Effect.Effect<FoundUse[], E, R>) {
      return uses.pipe(
        Effect.catchCause(() =>
          Effect.sync(() => {
            execution.logger.diagnostic('project_asset.uses_unknown');

            return null;
          }),
        ),
      );
    }

    const [withSites, released] = yield* Effect.all([
      unlessUnknown(withSiteUses(projectId, saved)),
      unlessUnknown(releaseUses(projectId)),
    ]);
    const isFullyChecked = withSites !== null && released !== null;
    const usesOf = Map.groupBy(withSites ?? saved, ({ assetId }) => assetId);
    const releasesOf = Map.groupBy(released ?? [], ({ assetId }) => assetId);

    return assets.map((asset) => {
      // A site shows what is saved too, so it only counts by itself.
      const found = usesOf.get(asset.id) ?? releasesOf.get(asset.id) ?? [];

      return {
        ...asset,
        uses: found.flatMap(({ assetId: _, hidden, ...use }): AssetUse[] =>
          hidden ? [] : [use],
        ),
        hasHiddenUses: found.some(({ hidden }) => hidden),
        isFullyChecked,
      };
    });
  }, Effect.provide(reads));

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
   * Removes an image from the library. One that something still uses cannot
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

    const uses = (yield* savedAssetUses(projectId, {
      includeAllItemUses: true,
    }).pipe(
      Effect.flatMap((saved) => withSiteUses(projectId, saved)),
      Effect.provide(reads),
    )).filter((use) => use.assetId === assetId);
    const places = namesOfUses(uses);

    if (places.length > 0) {
      return yield* Effect.fail(new AssetInUseError({ places }));
    }

    const site = uses.find((use) => use.kind === 'site');

    if (site) {
      return yield* Effect.fail(
        new SiteImageInUseError({ plugin: site.plugin }),
      );
    }

    const canRemove = sql`${isInProject(actor.id, projectId)} AND EXISTS (SELECT 1 FROM project_assets WHERE id = ${assetId} AND application_id = ${projectId} AND deleted_at IS NULL)`;
    const inUse = itemUsesAsset(projectId, assetId);
    yield* database
      .commit(sql`${canRemove} AND NOT ${inUse}`, [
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
      ])
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (error) =>
            Effect.flatMap(
              database.query(() =>
                db.all<{ inUse: number }>(
                  sql`SELECT ${inUse} AS inUse WHERE ${database.stillAllowed(canRemove)}`,
                ),
              ),
              ([current]) =>
                Effect.fail(
                  current?.inUse
                    ? new AssetInUseError({ places: ['A collection item'] })
                    : error,
                ),
            ),
        ),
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
