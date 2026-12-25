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

export type OnProgress = (percent: number) => void;

async function retried<Result>(send: () => Promise<Result>) {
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

/**
 * Stores a pack in the project's workspace and installs it here. Its icons are
 * sent in parts, which the server checks again, because one request could not
 * check a large pack.
 */
export async function storePack(
  projectId: string,
  facts: PackFacts,
  {
    content,
    samples,
    license,
  }: {
    content: IconPackContent;
    /** The names of the icons its page shows. */
    samples: readonly string[];
    /** The text its icons have to come with wherever they are copied. */
    license: string;
  },
  onProgress: OnProgress,
) {
  const icons = Object.entries(content.icons);
  const { pluginId, iconsPerFile } = await startIconPack({
    data: {
      projectId,
      pack: {
        ...facts,
        icons: icons.length,
        samples: Object.fromEntries(
          icons.filter(([name]) => samples.includes(name)),
        ),
      },
    },
  });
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

  return pluginId;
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
