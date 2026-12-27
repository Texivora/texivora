import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import { z } from 'zod';
import {
  installPlugin,
  listPlugins,
  removePlugin,
} from '../../../../server/functions';
import { iconsQueryOptions } from './icons';

export type ProjectPlugin = Awaited<ReturnType<typeof listPlugins>>[number];

export type PluginInstall = NonNullable<ProjectPlugin['install']>;

/** How the plugins are listed; the one shown in full is named by the path. */
export const pluginsSearch = z.object({
  /** A search through the plugins' names and descriptions. */
  q: z.string().max(200).optional().catch(undefined),
  show: z.enum(['installed', 'available']).optional().catch(undefined),
  /** By name from A to Z, unless it says otherwise. */
  sort: z.enum(['name-desc', 'installed']).optional().catch(undefined),
  /** What is being added to the workspace: an open icon pack, or own files. */
  add: z.enum(['icons', 'files']).optional().catch(undefined),
});

/** What is open over the plugin that is shown in full. */
export const pluginSearch = z.object({
  /** What its owner is changing: what it says about itself, or its icons. */
  edit: z.enum(['details', 'icons']).optional().catch(undefined),
});

export type PluginView = z.infer<typeof pluginsSearch>;

/**
 * Whether reading the plugins again is safe. An install without an ID has not
 * been started by the server yet, which would answer that there is none. The
 * plugins are invalidated once it has.
 */
function canRefetch({
  state,
}: {
  state: { data?: ProjectPlugin[] | undefined; isInvalidated: boolean };
}) {
  return (
    state.isInvalidated ||
    !state.data?.some(
      ({ install }) => install?.status === 'running' && !install.id,
    )
  );
}

/** The plugins, read often while one is being installed, for its progress. */
export function pluginsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['plugins', projectId],
    queryFn: () => listPlugins({ data: { projectId } }),
    refetchOnMount: canRefetch,
    refetchOnWindowFocus: canRefetch,
    refetchOnReconnect: canRefetch,
    refetchInterval: (query) =>
      canRefetch(query) &&
      query.state.data?.some(({ install }) => install?.status === 'running')
        ? 700
        : false,
  });
}

/** How far an install is, in percent, or null before it is known. */
export function installProgress({
  completed,
  total,
}: Pick<PluginInstall, 'completed' | 'total'>) {
  return total > 0 ? Math.round((completed / total) * 100) : null;
}

/** The catalog for designers; others see only what the project has. */
export function offeredPlugins(plugins: ProjectPlugin[], canDesign: boolean) {
  return canDesign
    ? plugins
    : plugins.filter(({ installation }) => installation !== undefined);
}

/** The plugins that match the search and filter, in the chosen order. */
export function viewPlugins(
  plugins: ProjectPlugin[],
  { q, show, sort }: PluginView,
) {
  const words = (q ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matching = plugins.filter((plugin) => {
    const text =
      `${plugin.name} ${plugin.description} ${plugin.category}`.toLocaleLowerCase();
    const installed = plugin.installation !== undefined;

    return (
      words.every((word) => text.includes(word)) &&
      (show === undefined || installed === (show === 'installed'))
    );
  });

  return matching.sort((first, second) => {
    const byName = first.name.localeCompare(second.name);

    if (sort === 'name-desc') {
      return -byName;
    }

    if (sort === 'installed') {
      const byInstalled =
        Number(second.installation !== undefined) -
        Number(first.installation !== undefined);

      return byInstalled || byName;
    }

    return byName;
  });
}

/** Reads the plugins again, and the icons that came with them. */
export function refreshPlugins(client: QueryClient, projectId: string) {
  return Promise.all([
    client.invalidateQueries(pluginsQueryOptions(projectId)),
    client.invalidateQueries(iconsQueryOptions(projectId)),
  ]);
}

/** Shows an install as it is known here, until the server says more. */
function showInstall(
  client: QueryClient,
  projectId: string,
  pluginId: string,
  status: PluginInstall['status'],
) {
  client.setQueryData(pluginsQueryOptions(projectId).queryKey, (plugins) =>
    plugins?.map((plugin) =>
      plugin.id === pluginId
        ? {
            ...plugin,
            install: { id: '', pluginId, status, completed: 0, total: 0 },
          }
        : plugin,
    ),
  );
}

/** Starts an install, which goes on after this has answered. */
export function installPluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: installPlugin,
    onMutate: async ({ data: { pluginId } }, { client }) => {
      await client.cancelQueries(pluginsQueryOptions(projectId));
      showInstall(client, projectId, pluginId, 'running');
    },
    onSuccess: (_data, _variables, _result, { client }) =>
      Promise.all([
        refreshPlugins(client, projectId),
        client.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
    onError: (_error, { data: { pluginId } }, _result, { client }) =>
      showInstall(client, projectId, pluginId, 'failed'),
  });
}

export function removePluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: removePlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      refreshPlugins(client, projectId),
  });
}
