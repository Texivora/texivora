import {
  closedDraftChanges,
  draftChanges,
  draftFiles,
  drafts,
  oauthConsent,
  projectAssets,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  AssetLimitError,
  DraftImageError,
} from '@texivora/kernel';
import { signJWT, verifyJWT } from 'better-auth/crypto';
import { and, asc, eq, isNull, lte, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { findConnected, isRecorded } from '../agents/connections';
import type { ConnectedAgent } from '../auth/agent-auth';
import { Config } from '../config/config';
import { DatabaseError } from '../errors';
import { assetName, describeImage } from '../media/image-validation';
import { parseWebAddress } from '../website/address';
import { downloadImage } from '../website/download';
import { WebsiteFetch } from '../website/read';
import { maximumAssets } from './assets';
import { forgetDiscarded } from './closed-drafts';
import { Database } from './database';
import { openDrafts } from './draft-records';
import { DraftStore, roomInDraft } from './draft-store';
import { Execution } from './execution';
import { underHourlyLimit } from './hourly-limit';
import { assetKey, Storage } from './storage';

/** How many images an app has of its own while it is a draft. */
const maximumDraftImages = 40;
/** How many images agents can have downloaded in an hour, for one owner. */
const downloadsPerHour = 100;
/** How long an agent can upload files with one pass, in seconds. */
const passLifetime = 15 * 60;
/** How many files one run deletes. The next run is a minute later. */
const deletedPerRun = 20;

/** What an upload pass is for: one connection's uploads to one draft. */
const passClaims = z.object({
  projectId: z.string(),
  draftId: z.string(),
  userId: z.string(),
  connection: z.string(),
});

/** The end of an address, which is what its file is called. */
function fileName(address: URL) {
  const name = address.pathname.split('/').at(-1) ?? '';

  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/**
 * The images that agents add to a draft of an app. They are stored where the
 * library keeps its own, and join it when the draft is accepted.
 */
const makeDraftImages = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const store = yield* DraftStore;
  const storage = yield* Storage;
  const execution = yield* Execution;
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = yield* Config;
  const { scope, readDraft, requireAgent, retried } = store;
  // Not the secret itself, so that nothing else it signs passes for a pass.
  const passSecret = `draft-images:${BETTER_AUTH_SECRET}`;

  function removeBytes(key: string) {
    return storage.remove(key).pipe(
      Effect.as(true),
      Effect.catchCause(() =>
        Effect.sync(() => {
          execution.logger.diagnostic('draft_image.cleanup_failed');

          return false;
        }),
      ),
    );
  }

  const requireRoom = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { images } = yield* readDraft(projectId, draftId);

    if (images.length >= maximumDraftImages) {
      return yield* Effect.fail(new AppDraftError({ reason: 'images' }));
    }
  });

  /** Keeps an image in a draft, once its bytes are what the library takes. */
  const addImage = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    { name, bytes }: { name: string; bytes: Uint8Array },
  ) {
    yield* requireAgent;
    const { actor, authorized } = yield* scope(projectId);
    const image = describeImage(bytes);

    if (!image) {
      return yield* Effect.fail(new DraftImageError({ reason: 'type' }));
    }

    yield* requireRoom(projectId, draftId);
    const id = crypto.randomUUID();
    const key = assetKey(projectId, id);
    const document = { name, ...image, size: bytes.byteLength };

    // Noted before it is stored, so the file is found again whatever happens.
    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openDrafts(actor.id, projectId)})`,
      [db.insert(draftFiles).values({ id, draftId, key })],
    );
    yield* storage.put(key, bytes, image.contentType).pipe(
      Effect.andThen(
        retried(
          Effect.gen(function* () {
            yield* requireRoom(projectId, draftId);
            yield* store.insertChange(
              projectId,
              draftId,
              { kind: 'image', id, document },
              roomInDraft(draftId, 'image', maximumDraftImages),
            );
          }),
        ),
      ),
      Effect.onError(() => removeBytes(key)),
    );

    return {
      assetId: id,
      name,
      width: image.width,
      height: image.height,
    };
  });

  /** Downloads an image from a public address into a draft. */
  const downloadToDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    from: string,
    name: string | undefined,
  ) {
    yield* requireAgent;
    const { project, audit, authorized } = yield* scope(projectId);
    const address = parseWebAddress(from);

    if (!address) {
      return yield* Effect.fail(new DraftImageError({ reason: 'address' }));
    }

    yield* requireRoom(projectId, draftId);
    const operation = 'app_draft.image_downloaded';
    yield* commit(
      sql`${authorized} AND ${underHourlyLimit(project.workspaceId, operation, downloadsPerHour)}`,
      [audit(operation)],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on the limit.
        () => Effect.fail(new DraftImageError({ reason: 'limit' })),
      ),
    );
    const send = yield* WebsiteFetch;
    const bytes = yield* Effect.tryPromise({
      try: () => downloadImage(send, address.href),
      catch: (cause) =>
        new DraftImageError({ reason: 'unreachable' }, { cause }),
    });

    if (!bytes) {
      return yield* Effect.fail(new DraftImageError({ reason: 'type' }));
    }

    return yield* addImage(projectId, draftId, {
      // Agents often give a file's name here too.
      name: name
        ? name.replace(/\.(png|jpe?g|webp|gif)$/i, '') || name
        : assetName(fileName(address)),
      bytes,
    });
  });

  /**
   * Lets an agent upload files from where it runs. A model cannot send a file
   * through a tool, so its shell does, and never sees the agent's own access.
   */
  const prepareUpload = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const agent = yield* requireAgent;
    const { actor } = yield* scope(projectId);
    yield* requireRoom(projectId, draftId);
    const [connection] = yield* query(() =>
      db
        .select({ id: oauthConsent.referenceId })
        .from(oauthConsent)
        .where(
          and(
            eq(oauthConsent.userId, actor.id),
            eq(oauthConsent.clientId, agent.id),
            isRecorded(db),
          ),
        ),
    );

    if (!connection?.id) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const claims: z.infer<typeof passClaims> = {
      projectId,
      draftId,
      userId: actor.id,
      connection: connection.id,
    };
    const pass = yield* Effect.promise(() =>
      signJWT(claims, passSecret, passLifetime),
    );

    return {
      address: `${new URL(BETTER_AUTH_URL).origin}/api/projects/${projectId}/drafts/${draftId}/images`,
      pass,
      expiresAt: new Date(Date.now() + passLifetime * 1000).toISOString(),
    };
  });

  /** The agent an upload pass is for, while it is connected and in time. */
  const readPass = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    pass: string,
  ) {
    const claims = passClaims.safeParse(
      yield* Effect.promise(() => verifyJWT(pass, passSecret)),
    ).data;

    if (claims?.projectId !== projectId || claims.draftId !== draftId) {
      return undefined;
    }

    const found = yield* Effect.tryPromise({
      try: async () => findConnected(db, claims.userId, claims.connection),
      catch: (cause) => new DatabaseError(undefined, { cause }),
    });

    if (!found) {
      return undefined;
    }

    const { agentId, ...person } = found;

    return {
      id: agentId,
      user: person,
      permissions: ['projects:read', 'drafts:write'],
    } satisfies ConnectedAgent;
  });

  /** The images that only a draft has. */
  const listImages = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    yield* scope(projectId);
    yield* readDraft(projectId, draftId);
    const field = <Value>(name: string) =>
      sql<Value>`${draftChanges.document} ->> ${`$.${name}`}`;

    return yield* query(() =>
      db
        .select({
          id: draftChanges.resourceId,
          name: field<string>('name'),
          width: field<number>('width'),
          height: field<number>('height'),
        })
        .from(draftChanges)
        .where(
          and(
            eq(draftChanges.draftId, draftId),
            eq(draftChanges.kind, 'image'),
          ),
        )
        .orderBy(asc(sql`rowid`)),
    );
  });

  /**
   * What moves a draft's images to the library, in the batch that accepts it:
   * the guard for it, and the statements to run while the draft is there.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    { count, now, actorId }: { count: number; now: Date; actorId: string },
  ) {
    if (count === 0) {
      return { guard: sql`TRUE`, statements: [] };
    }

    const library = sql`(SELECT count(*) FROM ${projectAssets} WHERE application_id = ${projectId} AND deleted_at IS NULL)`;
    const [state] = yield* query(() =>
      db
        .select({ total: sql<number>`${library}`.as('total') })
        .from(drafts)
        .where(eq(drafts.id, draftId)),
    );

    if (state && state.total + count > maximumAssets) {
      return yield* Effect.fail(new AssetLimitError({ limit: maximumAssets }));
    }

    const field = (name: string) =>
      sql`json_extract(${draftChanges.document}, ${`$.${name}`})`;
    const ofImages = and(
      eq(draftChanges.draftId, draftId),
      eq(draftChanges.kind, 'image'),
    );

    return {
      guard: sql`${library} + ${count} <= ${maximumAssets}`,
      statements: [
        db.insert(projectAssets).select(
          db
            .select({
              id: draftChanges.resourceId,
              applicationId: sql<string>`${projectId}`.as('application_id'),
              key: draftFiles.key,
              name: sql<string>`${field('name')}`.as('name'),
              contentType: sql<string>`${field('contentType')}`.as(
                'content_type',
              ),
              size: sql<number>`${field('size')}`.as('size'),
              width: sql<number>`${field('width')}`.as('width'),
              height: sql<number>`${field('height')}`.as('height'),
              actorId: sql<string>`${actorId}`.as('actor_id'),
              deletedAt: sql<null>`NULL`.as('deleted_at'),
              // The library shows the newest first.
              createdAt:
                sql<Date>`${now.getTime()} + row_number() OVER (ORDER BY ${draftChanges}.rowid)`.as(
                  'created_at',
                ),
            })
            .from(draftChanges)
            .innerJoin(draftFiles, eq(draftFiles.id, draftChanges.resourceId))
            .where(ofImages),
        ),
        // The library has these files now, so they outlive the draft.
        db
          .delete(draftFiles)
          .where(
            sql`${draftFiles.id} IN (SELECT resource_id FROM ${draftChanges} WHERE ${ofImages})`,
          ),
      ],
    };
  });

  /** Deletes drafts nobody decided on in time, and files without a draft. */
  const clearDrafts = Effect.fnUntraced(function* () {
    yield* query(() =>
      db.delete(drafts).where(lte(drafts.expiresAt, new Date())),
    );
    yield* query(() => forgetDiscarded(db, new Date()));
    const files = yield* query(() =>
      db
        .select({ id: draftFiles.id, key: draftFiles.key })
        .from(draftFiles)
        .where(
          and(
            isNull(draftFiles.draftId),
            // Someone can look back at what they discarded for a while.
            sql`${draftFiles.id} NOT IN (SELECT ${closedDraftChanges.resourceId} FROM ${closedDraftChanges} WHERE ${closedDraftChanges.kind} = 'image')`,
            // Never one that the library has, whatever went wrong before.
            sql`NOT EXISTS (SELECT 1 FROM ${projectAssets} WHERE ${projectAssets.id} = ${draftFiles.id})`,
          ),
        )
        .limit(deletedPerRun),
    );

    yield* Effect.forEach(files, ({ id, key }) =>
      Effect.gen(function* () {
        // One that could not be deleted is tried again by the next run.
        if (yield* removeBytes(key)) {
          yield* query(() =>
            db.delete(draftFiles).where(eq(draftFiles.id, id)),
          );
        }
      }),
    );
  });

  return {
    addImage,
    downloadToDraft,
    prepareUpload,
    readPass,
    listImages,
    acceptance,
    clearDrafts,
  };
});

export class DraftImages extends Context.Service<DraftImages>()(
  '@texivora/backend/DraftImages',
  { make: makeDraftImages },
) {
  static layer = Layer.effect(DraftImages, DraftImages.make);
}
