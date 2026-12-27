import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate, useParams } from '@tanstack/react-router';
import { notify } from '../../../../-utils/notify';
import {
  deletePluginMutationOptions,
  isPluginAt,
  type ProjectPlugin,
  refreshPlugins,
  removePluginMutationOptions,
} from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Deletes a plugin that the workspace added, and leaves its page. */
export function useDeletePlugin(plugin: ProjectPlugin) {
  const { projectId } = projectRoute.useParams();
  const { pluginId } = useParams({ strict: false });
  const navigate = useNavigate();
  const client = useQueryClient();
  const { name } = plugin;

  return useMutation({
    ...deletePluginMutationOptions(projectId),
    onSuccess: async () => {
      // Its page is left before the list no longer has it.
      if (isPluginAt(plugin, pluginId)) {
        await navigate({
          from: '/projects/$projectId/plugins',
          to: '/projects/$projectId/plugins',
          params: { projectId },
          search: (previous) => previous,
          replace: true,
        });
      }

      notify.success(`Deleted ${name}`);
      await refreshPlugins(client, projectId);
    },
    onError: (cause) => notify.error(`${name} was not deleted`, cause.message),
  });
}

/** Removes a plugin from the project, where its page is not there to tell. */
export function useRemovePlugin({ name }: ProjectPlugin) {
  const { projectId } = projectRoute.useParams();

  return useMutation({
    ...removePluginMutationOptions(projectId),
    onSuccess: () => notify.success(`Removed ${name}`),
    onError: (cause) => notify.error(`${name} was not removed`, cause.message),
  });
}
