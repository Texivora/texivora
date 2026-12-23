import { pluginInstallations } from '@texivora/database/schema';
import {
  type IconDrawing,
  type IconRef,
  iconDrawing,
  iconKey,
  type PackLicense,
} from '@texivora/kernel';
import { and, eq, inArray } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { StorageError } from '../errors';
import { catalog } from '../plugins/catalog';
import { Applications } from './applications';
import { Database } from './database';
import { Storage } from './storage';

/** What an installed pack has in it. Its names are in the order of its files. */
export const packIndex = z.object({
  iconsPerFile: z.number().int().positive(),
  names: z.array(z.string()),
  aliases: z.record(z.string(), z.string()),
  /** The license text its icons have to come with wherever they are copied. */
  license: z.string(),
});
const packFile = z.record(z.string(), iconDrawing);

/** Where the checked icons of an installed pack are kept. */
export function packKey(digest: string, name: string) {
  return `plugins/${digest.replace('sha256:', '')}/${name}.json`;
}

function packName(id: string) {
  return catalog.find((entry) => entry.id === id)!.plugin.name;
}

const makeIcons = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const applications = yield* Applications;
  const storage = yield* Storage;

  const installedPacks = Effect.fnUntraced(function* (projectId: string) {
    return yield* query(() =>
      db
        .select({
          id: pluginInstallations.pluginId,
          digest: pluginInstallations.artifactDigest,
        })
        .from(pluginInstallations)
        .where(
          and(
            eq(pluginInstallations.applicationId, projectId),
            inArray(
              pluginInstallations.pluginId,
              catalog.map((entry) => entry.id),
            ),
          ),
        ),
    );
  });

  const read = Effect.fnUntraced(function* <Content>(
    key: string,
    content: z.ZodType<Content>,
  ) {
    const bytes = yield* storage.bytes(key);

    if (!bytes) {
      return yield* Effect.fail(new StorageError(undefined));
    }

    return yield* Effect.try({
      try: () => content.parse(JSON.parse(new TextDecoder().decode(bytes))),
      catch: (cause) => new StorageError(undefined, { cause }),
    });
  });

  /** The names of the icons a project can use, by the pack they are in. */
  const listIcons = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'read');

    return yield* Effect.forEach(
      yield* installedPacks(projectId),
      ({ id, digest }) =>
        read(packKey(digest, 'index'), packIndex).pipe(
          Effect.map(({ iconsPerFile, names, aliases }) => ({
            id,
            digest,
            name: packName(id),
            iconsPerFile,
            names,
            aliases,
          })),
        ),
      { concurrency: 4 },
    );
  });

  /**
   * What the icons in one file of an installed pack draw, or null when the
   * pack was removed or changed since its names were listed.
   */
  const readIcons = Effect.fnUntraced(function* (
    projectId: string,
    { pack, digest, file }: { pack: string; digest: string; file: number },
  ) {
    yield* applications.requireApplication(projectId, 'read');
    const installed = yield* installedPacks(projectId);

    return installed.some((item) => item.id === pack && item.digest === digest)
      ? yield* read(packKey(digest, `icons-${file}`), packFile)
      : null;
  });

  /**
   * What each of these icons draws, by its `iconKey`, and the licenses of
   * their packs. One whose pack is not installed, or does not have it, is
   * left out.
   */
  const drawings = Effect.fnUntraced(function* (
    projectId: string,
    icons: readonly IconRef[],
  ) {
    const found = new Map<string, IconDrawing>();
    const licenses: PackLicense[] = [];

    if (icons.length === 0) {
      return { icons: found, licenses };
    }

    for (const { id, digest } of yield* installedPacks(projectId)) {
      const wanted = icons.filter(({ pack }) => pack === id);

      if (wanted.length === 0) {
        continue;
      }

      const { names, iconsPerFile, license } = yield* read(
        packKey(digest, 'index'),
        packIndex,
      );
      licenses.push({ pack: packName(id), text: license });
      const files = new Set(
        wanted.flatMap(({ name }) => {
          const at = names.indexOf(name);

          return at < 0 ? [] : [Math.floor(at / iconsPerFile)];
        }),
      );
      const contents = yield* Effect.forEach(
        files,
        (file) => read(packKey(digest, `icons-${file}`), packFile),
        { concurrency: 4 },
      );

      for (const icon of wanted) {
        const drawing = contents.find((content) =>
          Object.hasOwn(content, icon.name),
        )?.[icon.name];

        if (drawing) {
          found.set(iconKey(icon), drawing);
        }
      }
    }

    return { icons: found, licenses };
  });

  return { listIcons, readIcons, drawings };
});

export class Icons extends Context.Service<Icons>()('@texivora/backend/Icons', {
  make: makeIcons,
}) {
  static layer = Layer.effect(Icons, Icons.make);
}
