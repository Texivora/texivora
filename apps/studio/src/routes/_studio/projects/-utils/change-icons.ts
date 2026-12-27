import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type { IconPackContent } from '@texivora/icons';
import { readPackIcons, startIconChange } from '../../../../server/functions';
import type { ProjectPlugin } from './plugins';
import {
  type OnProgress,
  packSamples,
  refreshChangedPack,
  retried,
  sendIcons,
} from './store-pack';
import { packDrawings, type SvgPack, sampleNames } from './svg-files';

type Drawings = IconPackContent['icons'];

/** How many files of a pack are read at the same time. */
const parallel = 4;

/** What someone does to a pack before it is saved. */
export type IconChange = {
  /** Icons to add, or to use instead of the ones with the same name. */
  added: SvgPack['icons'];
  /** Whether added icons with one color take the color of the text. */
  textColor: boolean;
  removed: ReadonlySet<string>;
};

export const noChange: IconChange = {
  added: [],
  textColor: true,
  removed: new Set(),
};

/** Every icon of a pack that the workspace's owner brought. */
export function packContentQueryOptions(
  projectId: string,
  { id, version }: Pick<ProjectPlugin, 'id' | 'version'>,
) {
  function readFile(file: number) {
    return retried(() =>
      readPackIcons({ data: { projectId, pluginId: id, file } }),
    );
  }

  return queryOptions({
    queryKey: ['pack-content', projectId, id, version],
    queryFn: async () => {
      const first = await readFile(0);
      const files = [first];

      for (let start = 1; start < first.files; start += parallel) {
        const length = Math.min(parallel, first.files - start);

        files.push(
          ...(await Promise.all(
            Array.from({ length }, (_, index) => readFile(start + index)),
          )),
        );
      }

      const icons: Drawings = Object.assign(
        {},
        ...files.map((file) => file.icons),
      );

      return { version: first.version, icons };
    },
    // Nothing changes the icons of a version.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/** The icons that were read last win over ones with the same name. */
export function addIcons(change: IconChange, icons: SvgPack['icons']) {
  const names = new Set(icons.map(({ name }) => name));

  return {
    ...change,
    added: [...icons, ...change.added.filter(({ name }) => !names.has(name))],
    removed: new Set([...change.removed].filter((name) => !names.has(name))),
  };
}

export function toggleIcon(change: IconChange, name: string): IconChange {
  const removed = new Set(change.removed);

  if (!removed.delete(name)) {
    removed.add(name);
  }

  return { ...change, removed };
}

/** All icons to choose from, the added ones first, and what is changed. */
export function changedIcons(
  current: Drawings,
  { added, textColor, removed }: IconChange,
) {
  const drawings = packDrawings({ icons: added }, textColor);
  const icons = { ...drawings, ...current, ...drawings };
  const kept = Object.fromEntries(
    Object.entries(icons)
      .filter(([name]) => !removed.has(name))
      .sort(([first], [second]) => first.localeCompare(second)),
  );
  const names = Object.keys(kept);

  return {
    icons,
    kept,
    counts: {
      total: names.length,
      added: names.filter((name) => !Object.hasOwn(current, name)).length,
      replaced: names.filter(
        (name) => Object.hasOwn(current, name) && Object.hasOwn(drawings, name),
      ).length,
      removed: Object.keys(current).filter((name) => removed.has(name)).length,
    },
  };
}

/** Gives a pack these icons instead of the ones it has. */
export function changeIconsMutationOptions(
  projectId: string,
  pluginId: string,
  onProgress: OnProgress,
) {
  return mutationOptions({
    mutationFn: async ({
      version,
      icons,
    }: {
      /** The version they were changed from. */
      version: string;
      icons: Drawings;
    }) => {
      const names = Object.keys(icons);
      const started = await startIconChange({
        data: {
          projectId,
          pluginId,
          change: {
            version,
            icons: names.length,
            samples: packSamples(icons, sampleNames(names)),
          },
        },
      });

      await sendIcons(
        projectId,
        started,
        // It keeps the license text it has.
        { content: { icons, aliases: {} }, license: '' },
        onProgress,
      );
    },
    onSuccess: refreshChangedPack,
  });
}
