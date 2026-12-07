import { applications, pluginInstallations } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { notes } from '@texivora/notes-plugin';
import { and, eq } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { applicationAccess } from './application-access';
import { Database } from './database';
import { bundledNotesRelease, Notes } from './notes';

const builtInNotes = {
  ...bundledNotesRelease,
  name: notes.name,
  description: 'Create and organize plain-text notes in your application.',
  permissions: notes.permissions,
};

const makePlugins = Effect.gen(function* () {
  const database = yield* Database;
  const notesService = yield* Notes;
  const { db } = database;

  const listPlugins = Effect.fnUntraced(function* (applicationId: string) {
    const actor = yield* Actor;
    const [application] = yield* database.query(() =>
      db
        .select({ id: applications.id, name: applications.name })
        .from(applications)
        .where(
          and(
            eq(applications.id, applicationId),
            applicationAccess(actor.id, applicationId, 'read'),
          ),
        ),
    );

    if (!application) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [managed] = yield* database.query(() =>
      db
        .select({ id: applications.id })
        .from(applications)
        .where(
          and(
            eq(applications.id, applicationId),
            applicationAccess(actor.id, applicationId, 'write'),
          ),
        ),
    );
    const canManage = !!managed;
    const records = yield* database.query(() =>
      db
        .select()
        .from(pluginInstallations)
        .where(
          and(
            eq(pluginInstallations.applicationId, applicationId),
            applicationAccess(actor.id, applicationId, 'read'),
          ),
        ),
    );
    const installed = records.map((record) => {
      const available =
        record.pluginId === builtInNotes.pluginId &&
        record.releaseVersion === builtInNotes.version &&
        record.artifactDigest === builtInNotes.artifactDigest;
      const status = !record.enabled
        ? 'disabled'
        : !available
          ? 'unavailable'
          : !record.allowRead
            ? 'permission-denied'
            : 'ready';

      return {
        id: record.id,
        pluginId: record.pluginId,
        name:
          record.pluginId === builtInNotes.pluginId
            ? builtInNotes.name
            : 'Unavailable plugin',
        version: record.releaseVersion,
        status,
        canRead: record.enabled && available && record.allowRead,
        canWrite: canManage && record.enabled && available && record.allowWrite,
      };
    });

    return {
      application,
      canManage,
      available: canManage ? [builtInNotes] : [],
      installed,
    };
  });

  const installPlugin = Effect.fnUntraced(function* (input: {
    applicationId: string;
    pluginId: string;
    version: string;
    artifactDigest: string;
  }) {
    if (
      input.pluginId !== builtInNotes.pluginId ||
      input.version !== builtInNotes.version ||
      input.artifactDigest !== builtInNotes.artifactDigest
    ) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return yield* notesService.installNotes(input.applicationId);
  });

  return { listPlugins, installPlugin };
});

export class Plugins extends Context.Service<Plugins>()(
  '@texivora/backend/Plugins',
  { make: makePlugins },
) {
  static layer = Layer.effect(Plugins, Plugins.make);
}
