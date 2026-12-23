import { mutationOptions, queryOptions } from '@tanstack/react-query';
import {
  installPlugin,
  listPlugins,
  removePlugin,
} from '../../../../server/functions';

export type ProjectPlugin = Awaited<ReturnType<typeof listPlugins>>[number];

export function pluginsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['plugins', projectId],
    queryFn: () => listPlugins({ data: { projectId } }),
  });
}

export function installPluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: installPlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries(pluginsQueryOptions(projectId)),
  });
}

export function removePluginMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: removePlugin,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries(pluginsQueryOptions(projectId)),
  });
}
