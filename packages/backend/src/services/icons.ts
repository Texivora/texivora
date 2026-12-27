import {
  pluginInstallations,
  workspacePlugins,
} from '@texivora/database/schema';
import {
  type IconDrawing,
  type IconRef,
  iconDrawing,
  iconKey,
  type PackLicense,
} from '@texivora/kernel';
import { and, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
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
export const packFile = z.record(z.string(), iconDrawing);

const packLicense = z.object({ name: z.string(), url: z.string() });

/** Who made a pack that someone brought, as it was last written down. */
function credits(
  pack: string,
  author: string,
  { name, url }: z.infer<typeof packLicense>,
) {
  return `${pack} by ${author}\nLicense: ${name} (${url})`;
}

/** Where the checked icons of an installed pack are kept. */
export function packKey(digest: string, name: string) {
  return `plugins/${digest.replace('sha256:', '')}/${name}.json`;
}

/** Reads one of the files of a pack. */
export const readPackFile = Effect.fnUntraced(function* <Content>(
  storage: Storage['Service'],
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

const makeIcons = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const applications = yield* Applications;
  const storage = yield* Storage;

  const installedPacks = Effect.fnUntraced(function* (projectId: string) {
    const packs = yield* query(() =>
      db
        .select({
          id: pluginInstallations.pluginId,
          digest: pluginInstallations.artifactDigest,
          name: sql<
            string | null
          >`json_extract(${workspacePlugins.definition}, '$.name')`,
          author: workspacePlugins.author,
          origin: workspacePlugins.origin,
          license: sql<
            string | null
          >`json_extract(${workspacePlugins.definition}, '$.icons.license')`,
        })
        .from(pluginInstallations)
        .leftJoin(
          workspacePlugins,
          eq(workspacePlugins.id, pluginInstallations.pluginId),
        )
        .where(
          and(
            eq(pluginInstallations.applicationId, projectId),
            or(
              inArray(
                pluginInstallations.pluginId,
                catalog.map((entry) => entry.id),
              ),
              isNotNull(workspacePlugins.id),
            ),
          ),
        ),
    );

    return packs.map(({ id, digest, name: own, author, origin, license }) => {
      const name = own ?? catalog.find((entry) => entry.id === id)!.plugin.name;

      return {
        id,
        digest,
        name,
        // The text of an open pack names who made it, whatever it is called.
        credits:
          author && license && !origin
            ? credits(name, author, packLicense.parse(JSON.parse(license)))
            : null,
      };
    });
  });

  function read<Content>(key: string, content: z.ZodType<Content>) {
    return readPackFile(storage, key, content);
  }

  /** The names of the icons a project can use, by the pack they are in. */
  const listIcons = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'read');

    return yield* Effect.forEach(
      yield* installedPacks(projectId),
      ({ id, digest, name }) =>
        read(packKey(digest, 'index'), packIndex).pipe(
          Effect.map(({ iconsPerFile, names, aliases }) => ({
            id,
            digest,
            name,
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

    for (const { id, digest, name, credits: made } of yield* installedPacks(
      projectId,
    )) {
      const wanted = icons.filter(({ pack }) => pack === id);

      if (wanted.length === 0) {
        continue;
      }

      const { names, iconsPerFile, license } = yield* read(
        packKey(digest, 'index'),
        packIndex,
      );
      licenses.push({
        pack: name,
        text: [made, license].filter(Boolean).join('\n\n'),
      });
      const files = new Set(
        wanted.flatMap((icon) => {
          const at = names.indexOf(icon.name);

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
