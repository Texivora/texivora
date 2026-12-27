import type { QueryClient } from '@tanstack/react-query';
import type { IconPackContent } from '@texivora/icons';
import {
  finishIconPack,
  startIconPack,
  storeIcons,
} from '../../../../server/functions';
import { refreshPlugins } from './plugins';

/** How many files of icons are sent at the same time. */
const parallel = 4;
const maximumTries = 3;

/** What a pack says about itself; the icons say the rest. */
type PackFacts = Omit<
  Parameters<typeof startIconPack>[0]['data']['pack'],
  'icons' | 'samples'
>;

type PackParts = {
  content: IconPackContent;
  /** The names of the icons its page shows. */
  samples: readonly string[];
  /** The text its icons have to come with, if there is one. */
  license: string;
};

export type OnProgress = (percent: number) => void;

export async function retried<Result>(send: () => Promise<Result>) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send();
    } catch (cause) {
      if (attempt === maximumTries) {
        throw cause;
      }
    }
  }
}

/** The icons its page shows, by their names. */
export function packSamples(
  icons: IconPackContent['icons'],
  names: readonly string[],
) {
  return Object.fromEntries(
    Object.entries(icons).filter(([name]) => names.includes(name)),
  );
}

/**
 * Sends the icons of a pack that was started. They are sent in parts, which
 * the server checks again, because one request could not check a large pack.
 */
export async function sendIcons(
  projectId: string,
  { pluginId, iconsPerFile }: Awaited<ReturnType<typeof startIconPack>>,
  { content, license }: Pick<PackParts, 'content' | 'license'>,
  onProgress: OnProgress,
) {
  const icons = Object.entries(content.icons);
  const count = Math.ceil(icons.length / iconsPerFile);
  const files = Array.from({ length: count }, (_, file) => file).values();
  let stored = 0;

  async function sendFiles() {
    for (const file of files) {
      const start = file * iconsPerFile;
      const part = icons.slice(start, start + iconsPerFile);

      await retried(() =>
        storeIcons({
          data: { projectId, pluginId, file, icons: Object.fromEntries(part) },
        }),
      );
      stored += 1;
      onProgress(Math.round((stored / count) * 100));
    }
  }

  await Promise.all(Array.from({ length: parallel }, sendFiles));
  await finishIconPack({
    data: {
      projectId,
      pluginId,
      contents: {
        names: icons.map(([name]) => name),
        aliases: content.aliases,
        license,
      },
    },
  });
}

/** Stores a pack in the project's workspace and installs it here. */
export async function storePack(
  projectId: string,
  facts: PackFacts,
  { content, samples, license }: PackParts,
  onProgress: OnProgress,
) {
  const started = await startIconPack({
    data: {
      projectId,
      pack: {
        ...facts,
        icons: Object.keys(content.icons).length,
        samples: packSamples(content.icons, samples),
      },
    },
  });

  await sendIcons(projectId, started, { content, license }, onProgress);

  return started.pluginId;
}

/** Shows a pack that was just added, and its icons, wherever they are listed. */
export function refreshAddedPack(projectId: string) {
  return (
    _added: unknown,
    _pack: unknown,
    _result: unknown,
    { client }: { client: QueryClient },
  ) => refreshPlugins(client, projectId);
}

/** Shows what changed about a pack in every project that lists it. */
export function refreshChangedPack(
  _changed: unknown,
  _change: unknown,
  _result: unknown,
  { client }: { client: QueryClient },
) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['plugins'] }),
    client.invalidateQueries({ queryKey: ['icons'] }),
  ]);
}
