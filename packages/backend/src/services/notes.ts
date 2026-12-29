import {
  applications,
  auditEvents,
  pluginInstallations,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { createNotesServer, type NotesStorage } from '@texivora/notes-plugin';
import { notes } from '@texivora/notes-plugin/tables';
import { and, asc, eq, gt, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError, InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { activePart } from './parts';
import { tenantTable } from './tenant-table';

// The proof executes this bundled implementation only. This fingerprint identifies
// its source snapshot; it does not claim a published registry artifact exists.
export const bundledNotesRelease = {
  pluginId: '903b99db-b22a-4a11-8d77-c0859f1e853c',
  version: '0.0.0',
  artifactDigest:
    'sha256:d48d59159635282edd8b4ebfdc5887329f747a0021a7c0edbbfe140eb20baac3',
  sdkVersion: '0.15.0',
};

/**
 * The source before its queries and actions had labels. The current one takes,
 * gives and stores the same and needs the same access, so it also runs for a
 * project that installed that one. One that behaves differently must not.
 */
export const earlierNotesDigest =
  'sha256:1459e9ce9c8397ba6ed1e48e30edae2e6f5c111423510a58e19b2f8ad77fa3ee';

const cursorSchema = z
  .object({ createdAt: z.number().int().nonnegative(), id: z.string().min(1) })
  .strict();

function presentNote(record: typeof notes.$inferSelect) {
  return {
    id: record.id,
    title: record.title,
    body: record.body,
    revision: record.revision,
    createdAt: record.createdAt,
  };
}

function applicationAccess(
  actorId: string,
  applicationId: string,
  permission: 'read' | 'write',
) {
  const client =
    permission === 'read'
      ? sql`OR EXISTS (SELECT 1 FROM application_grants g WHERE g.application_id = a.id AND g.user_id = ${actorId})`
      : sql``;

  return sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${applicationId} AND ${activePart(applicationId, 'backend')} AND w.deleted_at IS NULL AND (w.owner_id = ${actorId} ${client}))`;
}

function installationAccess(
  installation: typeof pluginInstallations.$inferSelect,
  actorId: string,
  permission: 'read' | 'write',
) {
  const grant =
    permission === 'read' ? sql`i.allow_read = 1` : sql`i.allow_write = 1`;

  return sql`${applicationAccess(actorId, installation.applicationId, permission)} AND EXISTS (SELECT 1 FROM plugin_installations i WHERE i.id = ${installation.id} AND i.application_id = ${installation.applicationId} AND i.plugin_id = ${bundledNotesRelease.pluginId} AND i.release_version = ${bundledNotesRelease.version} AND i.artifact_digest IN (${bundledNotesRelease.artifactDigest}, ${earlierNotesDigest}) AND i.enabled = 1 AND i.revision = ${installation.revision} AND ${grant})`;
}

const makeNotes = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { db } = database;

  const installNotes = Effect.fnUntraced(function* (applicationId: string) {
    const actor = yield* Actor;
    const [application] = yield* database.query(() =>
      db
        .select()
        .from(applications)
        .where(
          and(
            eq(applications.id, applicationId),
            applicationAccess(actor.id, applicationId, 'write'),
          ),
        ),
    );

    if (!application) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const id = crypto.randomUUID();
    const [, records] = yield* database.commit(
      applicationAccess(actor.id, applicationId, 'write'),
      [
        db
          .insert(pluginInstallations)
          .values({
            id,
            applicationId,
            pluginId: bundledNotesRelease.pluginId,
            releaseVersion: bundledNotesRelease.version,
            artifactDigest: bundledNotesRelease.artifactDigest,
            allowRead: true,
            allowWrite: true,
          })
          .returning(),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: application.workspaceId,
          applicationId,
          operation: 'plugin.installed',
          executionId: execution.id,
        }),
      ],
    );

    return records[0]!;
  });

  const executeNotes = Effect.fnUntraced(function* (
    applicationId: string,
    installationId: string,
    request: unknown,
  ) {
    const actor = yield* Actor;
    const [record] = yield* database.query(() =>
      db
        .select({
          installation: pluginInstallations,
          workspaceId: applications.workspaceId,
        })
        .from(pluginInstallations)
        .innerJoin(
          applications,
          eq(applications.id, pluginInstallations.applicationId),
        )
        .where(
          and(
            eq(pluginInstallations.id, installationId),
            eq(pluginInstallations.applicationId, applicationId),
            applicationAccess(actor.id, applicationId, 'read'),
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const { installation, workspaceId } = record;
    const table = tenantTable(db, notes, { applicationId, installationId });
    const authorized = installationAccess(installation, actor.id, 'write');

    function audit(operation: string) {
      return db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId,
        applicationId,
        operation,
        executionId: execution.id,
      });
    }

    const storage: NotesStorage = {
      list: async (_context, input) => {
        const cursor = input.cursor
          ? cursorSchema.parse(JSON.parse(input.cursor))
          : undefined;
        const records = await table
          .select(
            and(
              installationAccess(installation, actor.id, 'read'),
              cursor
                ? or(
                    gt(notes.createdAt, cursor.createdAt),
                    and(
                      eq(notes.createdAt, cursor.createdAt),
                      gt(notes.id, cursor.id),
                    ),
                  )
                : undefined,
            ),
          )
          .orderBy(asc(notes.createdAt), asc(notes.id))
          .limit(input.limit + 1);
        const items = records.slice(0, input.limit).map(presentNote);
        const last = items.at(-1);

        return {
          items,
          ...(records.length > input.limit && last
            ? {
                nextCursor: JSON.stringify({
                  createdAt: last.createdAt,
                  id: last.id,
                }),
              }
            : {}),
        };
      },
      create: (_context, input) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const [, records] = yield* database.commit(authorized, [
              table
                .insert({
                  ...input,
                  id: crypto.randomUUID(),
                  createdAt: Date.now(),
                })
                .returning(),
              audit('note.created'),
            ]);

            return presentNote(records[0]!);
          }),
        ),
      update: (_context, input) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const current = sql`${eq(notes.id, input.id)} AND ${eq(notes.revision, input.expectedRevision)}`;
            const [, records] = yield* database.commit(
              sql`${authorized} AND ${table.has(current)}`,
              [
                table
                  .update(
                    {
                      title: input.title,
                      body: input.body,
                      revision: sql`${notes.revision} + 1`,
                    },
                    current,
                  )
                  .returning(),
                audit('note.updated'),
              ],
            );

            return presentNote(records[0]!);
          }),
        ),
    };
    const server = createNotesServer(storage);

    return yield* Effect.tryPromise({
      try: () =>
        server.execute(request, {
          context: {
            executionId: execution.id,
            actor: { id: actor.id },
            scope: { applicationId, installationId },
          },
          authorize: async ({ kind }) => {
            const [allowed] = await db
              .select({ id: pluginInstallations.id })
              .from(pluginInstallations)
              .where(
                and(
                  eq(pluginInstallations.id, installationId),
                  installationAccess(
                    installation,
                    actor.id,
                    kind === 'query' ? 'read' : 'write',
                  ),
                ),
              );

            return !!allowed;
          },
        }),
      catch: (cause) => {
        const failure = z.object({ code: z.string() }).safeParse(cause);

        if (failure.success && failure.data.code === 'permission_denied') {
          return new AccessDeniedError(undefined);
        }

        return failure.success && failure.data.code === 'execution_failed'
          ? new DatabaseError(undefined, { cause })
          : new InvalidInputError(undefined, { cause });
      },
    });
  });

  return { installNotes, executeNotes };
});

export class Notes extends Context.Service<Notes>()('@texivora/backend/Notes', {
  make: makeNotes,
}) {
  static layer = Layer.effect(Notes, Notes.make);
}
