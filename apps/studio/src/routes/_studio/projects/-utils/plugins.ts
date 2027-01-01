import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import type { OpenPack } from '@texivora/icons-plugin/open-packs';
import { matchesSearch } from '@texivora/plugin-sdk';
import { z } from 'zod';
import {
  deletePlugin,
  installPluginForWorkspace,
  listPlugins,
  removePlugin,
} from '../../../../server/functions';
import { iconsQueryOptions } from './icons';

export type ProjectPlugin = Awaited<ReturnType<typeof listPlugins>>[number];

/** A plugin in the list, which the workspace may not have yet. */
export type ListedPlugin = ProjectPlugin & {
  /** The open pack it is read from when it is installed. */
  openPack?: OpenPack;
  /** Whether its drawings are still being read. */
  drawingsLoading?: boolean;
};

export const pluginCategory = z.enum([
  'icons',
  'files',
  'utilities',
  'interface',
  'assets',
]);
export type PluginCategory = z.infer<typeof pluginCategory>;

export function categoryOf({ category, type }: ListedPlugin): PluginCategory {
  switch (category.toLowerCase()) {
    case 'icons':
    case 'icon packs':
      return 'icons';
    case 'file':
    case 'files':
    case 'file plugins':
      return 'files';
    default:
      return type === 'ui'
        ? 'interface'
        : type === 'assets'
          ? 'assets'
          : 'utilities';
  }
}

/** How the plugins are listed; the one shown in full is named by the path. */
export const pluginsSearch = z.object({
  /** A search through the plugins' names and descriptions. */
  q: z.string().max(200).optional().catch(undefined),
  show: z
    .enum(['installed', 'available', 'updates'])
    .optional()
    .catch(undefined),
  author: z.string().trim().min(1).max(200).optional().catch(undefined),
  source: z.enum(['built-in', 'other']).optional().catch(undefined),
  listing: z.literal('all').optional().catch(undefined),
  /** The category to return to after opening a plugin. */
  browse: pluginCategory.optional().catch(undefined),
  /** The installed ones first, unless it says otherwise. */
  sort: z.enum(['name', 'name-desc']).optional().catch(undefined),
});

/** What is open over the plugin that is shown in full. */
export const pluginSearch = z.object({
  /** What its owner is changing: what it says about itself, or its icons. */
  edit: z.enum(['details', 'icons']).optional().catch(undefined),
});

export type PluginView = z.infer<typeof pluginsSearch>;

export type PluginEdit = z.infer<typeof pluginSearch>['edit'];

/** The plugins the project's workspace has, and those the project does. */
export function pluginsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['plugins', projectId],
    queryFn: () => listPlugins({ data: { projectId } }),
  });
}

/** What names a plugin in the address of its page. */
export function pluginAddress({
  id,
  origin,
}: Pick<ProjectPlugin, 'id' | 'origin'>) {
  return origin ?? id;
}

/** The page of an open pack stays at its origin once it is installed. */
export function isPluginAt(
  { id, origin }: Pick<ProjectPlugin, 'id' | 'origin'>,
  pluginId: string | undefined,
) {
  return pluginId !== undefined && [id, origin].includes(pluginId);
}

/** The picture of the GitHub account that a plugin comes from, if it does. */
export function makerPicture({ sources }: Pick<ProjectPlugin, 'sources'>) {
  const [account] = sources.flatMap(
    ({ url }) => /^https:\/\/github\.com\/([\w-]+)/.exec(url)?.[1] ?? [],
  );

  return account && `https://github.com/${account}.png?size=112`;
}

/** All of them for designers; others see only what the project has. */
export function offeredPlugins(plugins: ProjectPlugin[], canDesign: boolean) {
  return canDesign
    ? plugins
    : plugins.filter(({ installation }) => installation !== undefined);
}

/** The plugins that match the search and filter, in the chosen order. */
export function viewPlugins(
  plugins: readonly ListedPlugin[],
  { q = '', show, sort, author, source }: PluginView,
  category?: PluginCategory,
) {
  const matching = plugins.filter((plugin) => {
    // An open pack is often known by its short name, such as "mdi".
    const authors = plugin.authors.map(({ name }) => name);
    const others = [...authors, ...(plugin.origin ? [plugin.origin] : [])];
    const installed = plugin.installation !== undefined;

    return (
      matchesSearch(plugin, q, others) &&
      (!category || categoryOf(plugin) === category) &&
      (!author || authors.includes(author)) &&
      (!source || plugin.isIncluded === (source === 'built-in')) &&
      (show === 'updates'
        ? installed &&
          plugin.version !== '' &&
          plugin.version !== plugin.installation?.version
        : show === undefined || installed === (show === 'installed'))
    );
  });

  return matching.sort((first, second) => {
    const byName = first.name.localeCompare(second.name);

    if (sort === 'name-desc') {
      return -byName;
    }

    if (sort === 'name') {
      return byName;
    }

    const byInstalled =
      Number(second.installation !== undefined) -
      Number(first.installation !== undefined);

    return byInstalled || byName;
  });
}

/** Reads the plugins again, and the icons that came with them. */
export function refreshPlugins(client: QueryClient, projectId: string) {
  return Promise.all([
    client.invalidateQueries(pluginsQueryOptions(projectId)),
    client.invalidateQueries(iconsQueryOptions(projectId)),
  ]);
}

/** Reads the plugins of every project again, for a change to all of them. */
function refreshAllPlugins(client: QueryClient) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['plugins'] }),
    client.invalidateQueries({ queryKey: ['icons'] }),
  ]);
}

export function removePluginMutationOptions() {
  return mutationOptions({
    mutationFn: removePlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      refreshAllPlugins(client),
  });
}

/** Installs a plugin in every project of the workspace, also later ones. */
export function installForWorkspaceMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: (pluginId: string) =>
      installPluginForWorkspace({ data: { projectId, pluginId } }),
    onSettled: (_data, _error, _variables, _result, { client }) =>
      refreshAllPlugins(client),
  });
}

export function deletePluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: (pluginId: string) =>
      deletePlugin({ data: { projectId, pluginId } }),
  });
}
