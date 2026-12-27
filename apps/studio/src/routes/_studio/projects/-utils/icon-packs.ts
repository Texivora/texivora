import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import { createClientOnlyFn } from '@tanstack/react-start';
import {
  drawSvgIcons,
  type NewIconPack,
  type OnProgress,
  type PackStore,
  pickSamples,
  receiveIcons,
  type SvgPack,
  sendIcons,
} from '@texivora/icons-plugin';
import type { OpenPack } from '@texivora/icons-plugin/open-packs';
import { z } from 'zod';
import {
  finishIconPack,
  readPackIcons,
  startIconChange,
  startIconPack,
  storeIcons,
} from '../../../../server/functions';
import { type ProjectPlugin, refreshPlugins } from './plugins';

// Reading packs is work for the browser, and large, so neither the server nor
// a page that does not add icons loads it.
const loadOpenPacks = createClientOnlyFn(
  () => import('@texivora/icons-plugin/open-packs'),
);
const loadSvgFiles = createClientOnlyFn(
  () => import('@texivora/icons-plugin/svg-files'),
);

export const packName = z.string().trim().min(1, 'Name the pack.').max(80);

/** What a person says about icons they bring. */
export const packCredits = z.object({
  author: z.string().trim().min(1, 'Say who made the icons.').max(200),
  license: z.string().trim().min(1, 'Say how you may use them.').max(100),
  website: z
    .url({ protocol: /^https$/, error: 'Enter an address with https://.' })
    .max(500),
});

export const uploadedPack = packCredits.extend({
  name: packName,
  /** Whether icons with one color take the color of the text around them. */
  textColor: z.boolean(),
});

/** Keeps the icons of a pack that was started in the project's workspace. */
function workspaceStore(projectId: string, pluginId: string): PackStore {
  return {
    storeFile: (file, icons) =>
      storeIcons({ data: { projectId, pluginId, file, icons } }),
    finish: (contents) =>
      finishIconPack({ data: { projectId, pluginId, contents } }),
  };
}

/** Adds a pack to the project's workspace and installs it in the project. */
async function addPack(
  projectId: string,
  pack: NewIconPack,
  content: Parameters<typeof sendIcons>[1],
  onProgress: OnProgress,
) {
  const { pluginId } = await startIconPack({ data: { projectId, pack } });

  await sendIcons(workspaceStore(projectId, pluginId), content, onProgress);

  return pluginId;
}

/** Shows a pack that was just added, and its icons, wherever they are listed. */
function refreshAddedPack(projectId: string) {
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

/** The open icon packs there are, by name. */
export function openPacksQueryOptions() {
  return queryOptions({
    queryKey: ['open-packs'],
    queryFn: async () => (await loadOpenPacks()).listOpenPacks(),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** A few icons of a pack, to see what it looks like before adding it. */
export function packSamplesQueryOptions(pack: OpenPack) {
  return queryOptions({
    queryKey: ['open-pack-samples', pack.prefix],
    queryFn: async () => (await loadOpenPacks()).readSamples(pack),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/** Copies an open pack to the project's workspace and installs it here. */
export function addOpenPackMutationOptions(
  projectId: string,
  onProgress: OnProgress,
) {
  return mutationOptions({
    mutationFn: async (open: OpenPack) => {
      const { readOpenPack } = await loadOpenPacks();
      const { pack, content, leftOut } = await readOpenPack(open);

      return {
        pluginId: await addPack(projectId, pack, content, onProgress),
        leftOut,
      };
    },
    onSuccess: refreshAddedPack(projectId),
  });
}

export function readSvgFilesMutationOptions(onProgress: OnProgress) {
  return mutationOptions({
    mutationFn: async (files: readonly File[]) =>
      (await loadSvgFiles()).readSvgFiles(files, onProgress),
  });
}

/** Stores icons that someone brings in the project's workspace. */
export function uploadPackMutationOptions(
  projectId: string,
  files: SvgPack,
  onProgress: OnProgress,
) {
  return mutationOptions({
    mutationFn: ({
      name,
      author,
      license,
      website,
      textColor,
    }: z.infer<typeof uploadedPack>) => {
      const icons = drawSvgIcons(files.icons, textColor);

      return addPack(
        projectId,
        {
          name,
          version: '1.0.0',
          author: { name: author },
          license: { name: license, url: website },
          icons: files.icons.length,
          samples: pickSamples(icons),
        },
        { icons, license: files.license ?? '' },
        onProgress,
      );
    },
    onSuccess: refreshAddedPack(projectId),
  });
}

/** Every icon of a pack that the workspace's owner brought. */
export function packContentQueryOptions(
  projectId: string,
  { id, version }: Pick<ProjectPlugin, 'id' | 'version'>,
) {
  return queryOptions({
    queryKey: ['pack-content', projectId, id, version],
    queryFn: () =>
      receiveIcons((file) =>
        readPackIcons({ data: { projectId, pluginId: id, file } }),
      ),
    // Nothing changes the icons of a version.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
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
      icons: NewIconPack['samples'];
    }) => {
      const started = await startIconChange({
        data: {
          projectId,
          pluginId,
          change: {
            version,
            icons: Object.keys(icons).length,
            samples: pickSamples(icons),
          },
        },
      });

      // Without a license, because it keeps the text it has.
      await sendIcons(
        workspaceStore(projectId, started.pluginId),
        { icons },
        onProgress,
      );
    },
    onSuccess: refreshChangedPack,
  });
}
