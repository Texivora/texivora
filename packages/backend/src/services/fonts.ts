import { core, font } from '@texivora/core-plugin';
import {
  type FontFace,
  type FontFiles,
  fontFiles,
  type PackLicense,
  usedFonts,
} from '@texivora/kernel';
import { contributionsTo } from '@texivora/plugin-sdk';
import { Context, Effect, Layer } from 'effect';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { askPlugin, installedIn } from './plugin-questions';
import { pluginFileKey, Storage } from './storage';

type Project = { id: string; workspaceId: string };

/** Whether a plugin has fonts for the text of projects. */
function givesFonts({ plugin }: IncludedServer) {
  return contributionsTo(plugin, core, 'fonts').length > 0;
}

/** Asks the plugins which fonts a project has. It knows none of them. */
const makeFonts = Effect.gen(function* () {
  const applications = yield* Applications;
  const database = yield* Database;
  const execution = yield* Execution;
  const storage = yield* Storage;
  const giving = (yield* IncludedServers).filter(givesFonts);

  /** All fonts of a project, those that it no longer offers too. */
  const ask = Effect.fnUntraced(function* (project: Project) {
    const actor = yield* Actor;
    const installed = yield* installedIn(database, giving, project.id);
    const answers = yield* Effect.tryPromise({
      try: () =>
        Promise.all(
          installed.flatMap(({ server, installationId }) =>
            contributionsTo(server.plugin, core, 'fonts').map(
              async ({ value }) =>
                font
                  .array()
                  .parse(
                    await askPlugin(database, server, {
                      answeredBy: value.lists,
                      input: undefined,
                      scope: {
                        workspaceId: project.workspaceId,
                        applicationId: project.id,
                        installationId,
                      },
                      actorId: actor.id,
                      executionId: execution.id,
                    }),
                  )
                  .map(({ faces, family, ...details }) => ({
                    ...details,
                    // It goes into CSS, so it is checked here as well.
                    ...fontFiles.parse({
                      family,
                      faces: faces.map((face) => ({
                        ...face,
                        plugin: server.name,
                      })),
                    }),
                  })),
            ),
          ),
        ),
      catch: (cause) => new DatabaseError(undefined, { cause }),
    });

    return answers
      .flat()
      .filter(
        ({ family }, index, all) =>
          all.findIndex((other) => other.family === family) === index,
      );
  });

  /** The fonts of a project, to choose from and to draw its text with. */
  const listFonts = Effect.fnUntraced(function* (projectId: string) {
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.viewProject',
    );

    return (yield* ask(project)).map(({ license: _, ...item }) => item);
  });

  /** The fonts that something names and the project doesn't have. */
  const missing = Effect.fnUntraced(function* (
    projectId: string,
    value: unknown,
  ) {
    // Then text keeps the fonts it has, as nothing says which there are.
    if (giving.length === 0) {
      return [];
    }

    const own = yield* listFonts(projectId);

    return usedFonts(value).filter(
      (name) => !own.some(({ family }) => family === name),
    );
  });

  /** A file of a font, for anyone who can read the project. */
  const readFont = Effect.fnUntraced(function* (
    projectId: string,
    { plugin, file }: Pick<FontFace, 'plugin' | 'file'>,
  ) {
    yield* applications.requireApplication(projectId, 'workspace.viewProject');

    // Other plugins can keep files that nobody should get.
    return giving.some(({ name }) => name === plugin)
      ? yield* storage.get(pluginFileKey(projectId, plugin, file))
      : null;
  });

  /** The files and licenses of these fonts. A device's own have none. */
  const filesOf = Effect.fnUntraced(function* (
    project: Project,
    families: readonly string[],
  ) {
    const used = (yield* ask(project)).filter(
      ({ family, faces }) => families.includes(family) && faces.length > 0,
    );

    return {
      fonts: used.map(({ family, faces }): FontFiles => ({ family, faces })),
      licenses: used.flatMap(({ name, license }): PackLicense[] =>
        license ? [{ pack: name, text: license }] : [],
      ),
    };
  });

  /** What is in a file of a font. */
  function bytesOf(projectId: string, { plugin, file }: FontFace) {
    return storage.bytes(pluginFileKey(projectId, plugin, file));
  }

  return { bytesOf, filesOf, listFonts, missing, readFont };
});

export class Fonts extends Context.Service<Fonts>()('@texivora/backend/Fonts', {
  make: makeFonts,
}) {
  static layer = Layer.effect(Fonts, Fonts.make);
}
