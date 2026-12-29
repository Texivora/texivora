import { createDatabase } from '@texivora/database';
import { workspacePlugins } from '@texivora/database/schema';
import { iconsPerFile, packFile, splitIcons } from '@texivora/icons-plugin';
import {
  iconsPerRequest,
  openPackParts,
} from '@texivora/icons-plugin/open-packs';
import { eq } from 'drizzle-orm';
import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { Actor } from '../services/actor';
import { IconPacks } from '../services/icon-packs';
import { packKey } from '../services/icons';
import type { PackCopy } from '../services/open-packs';
import { type BackendEnvironment, createServices } from './services';

/** Does a part of the work once, however often the copy is started again. */
export type DoStep = <Result extends Rpc.Serializable<Result>>(
  name: string,
  work: () => Promise<Result>,
) => Promise<Result>;

/** Runs something with the packs, as the person who asked for the copy. */
function asOwner(
  environment: BackendEnvironment,
  { actorId, agentId, pluginId }: PackCopy,
  run: (packs: IconPacks['Service']) => Effect.Effect<void, unknown, Actor>,
) {
  const actor = { id: actorId, email: '', name: '' };

  return Effect.runPromise(
    IconPacks.use(run).pipe(
      Effect.provideService(Actor, actor),
      Effect.provide(
        createServices(environment, {
          id: pluginId,
          headers: new Headers(),
          // Only to record who did it; the person's own rights are checked.
          agent: agentId
            ? { id: agentId, user: actor, permissions: [] }
            : undefined,
          logger: createOperationLogger(pluginId, 'workspace_plugin.copy', {
            minimumLevel: environment.LOG_LEVEL,
          }),
        }),
      ),
    ),
  );
}

async function readRow(environment: BackendEnvironment, pluginId: string) {
  const { db } = createDatabase(environment.DB);
  const [plugin] = await db
    .select({
      digest: workspacePlugins.digest,
      origin: workspacePlugins.origin,
      status: workspacePlugins.status,
      version: workspacePlugins.version,
    })
    .from(workspacePlugins)
    .where(eq(workspacePlugins.id, pluginId));

  return plugin;
}

/** The icons in a file that an earlier step could not fill. */
async function readFile(environment: BackendEnvironment, key: string) {
  const file = await environment.WORKSPACE_IMAGES.get(key);

  if (!file) {
    throw new Error('A part of the pack is gone.');
  }

  return Object.entries(packFile.parse(await file.json()));
}

/** Copies the icons, and then makes the pack ready and installs it. */
async function copyIcons(
  environment: BackendEnvironment,
  copy: PackCopy,
  step: DoStep,
) {
  const { digest, origin, names, aliases } = await step(
    'read-names',
    async () => {
      const plugin = await readRow(environment, copy.pluginId);

      if (!plugin?.origin) {
        throw new Error('There is no pack to copy.');
      }

      return {
        digest: plugin.digest,
        origin: plugin.origin,
        ...(await openPackParts(plugin.origin).readNames()),
      };
    },
  );
  const parts = openPackParts(origin);
  const stored: string[] = [];

  for (let start = 0; start < names.length; start += iconsPerRequest) {
    const before = stored.length;
    const added = await step(`copy-icons-${start}`, async () => {
      const icons = await parts.readIcons(
        names.slice(start, start + iconsPerRequest),
      );
      const file = Math.floor(before / iconsPerFile);
      // Icons that can't be used leave gaps, and files have to be full. What
      // is in the file stays in storage, as a step can't pass on that much.
      const started =
        before % iconsPerFile > 0
          ? await readFile(environment, packKey(digest, `icons-${file}`))
          : [];
      // When this step runs again, the file can have some of its icons.
      const others = started.filter(([name]) => !Object.hasOwn(icons, name));

      await Promise.all(
        splitIcons([...others, ...Object.entries(icons)]).map((part, index) =>
          environment.WORKSPACE_IMAGES.put(
            packKey(digest, `icons-${file + index}`),
            JSON.stringify(part),
            { httpMetadata: { contentType: 'application/json' } },
          ),
        ),
      );

      return Object.keys(icons);
    });

    stored.push(...added);
  }

  if (stored.length === 0) {
    throw new Error('None of the icons in the pack can be used here.');
  }

  await step('finish', async () => {
    // It was finished before, by a step that could not say so.
    const plugin = await readRow(environment, copy.pluginId);

    if (plugin?.status === 'ready') {
      return;
    }

    // Its icons can be of two versions if another came out meanwhile.
    if ((await parts.readVersion()) !== plugin?.version) {
      throw new Error('The pack got a new version while it was copied.');
    }

    const license = await parts.readLicense();
    const known = new Set(stored);

    await asOwner(environment, copy, (packs) =>
      packs.finishCopy(copy.projectId, copy.pluginId, {
        names: stored,
        aliases: Object.fromEntries(
          Object.entries(aliases).filter(([, name]) => known.has(name)),
        ),
        license,
      }),
    );
  });
}

/**
 * Copies an open pack to a workspace, in steps that are each small enough for
 * the server. What was stored of one that fails is deleted. The workspace and
 * the pack come from the plugin that was started, never from who runs this.
 */
export async function copyOpenPack(
  environment: BackendEnvironment,
  copy: PackCopy,
  step: DoStep,
) {
  try {
    await copyIcons(environment, copy, step);
  } catch (cause) {
    await step('discard', () =>
      asOwner(environment, copy, (packs) =>
        packs.discardPack(copy.projectId, copy.pluginId),
      ),
    );

    throw cause;
  }
}
