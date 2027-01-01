import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  skipToken,
} from '@tanstack/react-query';
import { createClientOnlyFn } from '@tanstack/react-start';
import {
  drawSvgIcons,
  type Following,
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
  discardIconPack,
  finishIconPack,
  readPackIcons,
  startIconChange,
  startIconPack,
  storeIcons,
} from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import {
  type ListedPlugin,
  type ProjectPlugin,
  refreshPlugins,
} from './plugins';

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

/**
 * Adds a pack to the project's workspace and installs it in the project. What
 * was stored of one that is stopped or fails is deleted.
 */
async function addPack(
  projectId: string,
  pack: NewIconPack,
  content: Parameters<typeof sendIcons>[1],
  following: Following,
) {
  const { pluginId } = await startIconPack({ data: { projectId, pack } });

  try {
    await sendIcons(workspaceStore(projectId, pluginId), content, following);
  } catch (cause) {
    // What stays behind is cleared the next time a pack is added.
    await discardIconPack({ data: { projectId, pluginId } }).catch(
      () => undefined,
    );

    throw cause;
  }

  return pluginId;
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

/** An open pack as the list of plugins shows it, before it is installed. */
function listOpenPack(openPack: OpenPack): ListedPlugin {
  const { origin, plugin } = openPack;

  return {
    ...plugin.describe(),
    id: origin,
    version: '',
    isIncluded: false,
    origin,
    offered: true,
    // The workspace has to have it first.
    offeredToAll: false,
    editable: undefined,
    elementActions: [],
    drawings: {},
    installation: undefined,
    openPack,
  };
}

/** The open icon packs there are, as plugins that can be installed. */
export function openPacksQueryOptions() {
  return queryOptions({
    queryKey: ['open-packs'],
    queryFn: async () =>
      (await (await loadOpenPacks()).listOpenPacks()).map(listOpenPack),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** A few icons of an open pack, to see what it looks like. */
export function packSamplesQueryOptions(pack: OpenPack | undefined) {
  return queryOptions({
    queryKey: ['open-pack-samples', pack?.prefix],
    queryFn: pack
      ? async () => (await loadOpenPacks()).readSamples(pack)
      : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/**
 * Copies an open pack to the project's workspace and installs it here. Tells
 * how many of its icons were left out.
 */
export async function addOpenPack(
  projectId: string,
  openPack: OpenPack,
  following: Following,
) {
  const { readOpenPack } = await loadOpenPacks();
  const { pack, content, leftOut } = await readOpenPack(
    openPack,
    following.signal,
  );

  await addPack(projectId, pack, content, following);

  return leftOut;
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
        { onProgress },
      );
    },
    // Here, so that whoever left the page meanwhile is told too.
    onSuccess: async (_pluginId, { name }, _result, { client }) => {
      await refreshPlugins(client, projectId);
      notify.success(`Added ${name}`);
    },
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
        { onProgress },
      );
    },
    onSuccess: refreshChangedPack,
  });
}
