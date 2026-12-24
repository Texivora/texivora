import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import {
  installPlugin,
  listPlugins,
  removePlugin,
} from '../../../../server/functions';
import { iconsQueryOptions } from './icons';

export type ProjectPlugin = Awaited<ReturnType<typeof listPlugins>>[number];

export function pluginsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['plugins', projectId],
    queryFn: () => listPlugins({ data: { projectId } }),
  });
}

/** Reads the plugins again, and the icons that came with them. */
function refreshPlugins(client: QueryClient, projectId: string) {
  return Promise.all([
    client.invalidateQueries(pluginsQueryOptions(projectId)),
    client.invalidateQueries(iconsQueryOptions(projectId)),
  ]);
}

export function installPluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: installPlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      refreshPlugins(client, projectId),
  });
}

export function removePluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: removePlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      refreshPlugins(client, projectId),
  });
}
