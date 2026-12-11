import {
  applications,
  auditEvents,
  notes,
  pluginInstallations,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { createNotesServer, type NotesStorage } from '@texivora/notes-plugin';
import { and, asc, eq, gt, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError, InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { activePart } from './parts';

// The proof executes this bundled implementation only. This fingerprint identifies
// its source snapshot; it does not claim a published registry artifact exists.
export const bundledNotesRelease = {
  pluginId: '903b99db-b22a-4a11-8d77-c0859f1e853c',
  version: '0.0.0',
  artifactDigest:
    'sha256:190b8f8f81c9c99ba5f81505a553ccd004d001a7814dd63494d4748d4afc86a3',
  sdkVersion: '0.1.0',
};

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

  return sql`${applicationAccess(actorId, installation.applicationId, permission)} AND EXISTS (SELECT 1 FROM plugin_installations i WHERE i.id = ${installation.id} AND i.application_id = ${installation.applicationId} AND i.plugin_id = ${bundledNotesRelease.pluginId} AND i.release_version = ${bundledNotesRelease.version} AND i.artifact_digest = ${bundledNotesRelease.artifactDigest} AND i.enabled = 1 AND i.revision = ${installation.revision} AND ${grant})`;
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
    const scope = and(
      eq(notes.applicationId, applicationId),
      eq(notes.installationId, installationId),
    );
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
        const records = await db
          .select()
          .from(notes)
          .where(
            and(
              scope,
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
              db
                .insert(notes)
                .values({
                  ...input,
                  id: crypto.randomUUID(),
                  applicationId,
                  installationId,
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
            const current = sql`EXISTS (SELECT 1 FROM notes WHERE id = ${input.id} AND application_id = ${applicationId} AND installation_id = ${installationId} AND revision = ${input.expectedRevision})`;
            const [, records] = yield* database.commit(
              sql`${authorized} AND ${current}`,
              [
                db
                  .update(notes)
                  .set({
                    title: input.title,
                    body: input.body,
                    revision: sql`${notes.revision} + 1`,
                  })
                  .where(
                    and(
                      scope,
                      eq(notes.id, input.id),
                      eq(notes.revision, input.expectedRevision),
                    ),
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
          authorize: async ({ permission }) => {
            if (permission !== 'read' && permission !== 'write') {
              return false;
            }

            const [allowed] = await db
              .select({ id: pluginInstallations.id })
              .from(pluginInstallations)
              .where(
                and(
                  eq(pluginInstallations.id, installationId),
                  installationAccess(installation, actor.id, permission),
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
