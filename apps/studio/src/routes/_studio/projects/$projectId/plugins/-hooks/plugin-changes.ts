import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { useStudioTabs } from '../../../../-components/tabs/state';
import { notify } from '../../../../-utils/notify';
import {
  deletePluginMutationOptions,
  isPluginAt,
  type ProjectPlugin,
  refreshPlugins,
  removePluginMutationOptions,
} from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/** Deletes a plugin that the workspace added, and leaves its page. */
export function useDeletePlugin(plugin: ProjectPlugin) {
  const { projectId } = projectRoute.useParams();
  const { q, show, sort } = pluginsRoute.useSearch();
  const router = useRouter();
  const tabs = useStudioTabs();
  const client = useQueryClient();
  const { name } = plugin;

  return useMutation({
    ...deletePluginMutationOptions(projectId),
    onSuccess: async () => {
      const { href } = router.buildLocation({
        to: '/projects/$projectId/plugins',
        params: { projectId },
        search: { q, show, sort },
      });

      // Its page is left before the list no longer has it.
      await tabs.closeDeleted(
        (resource) =>
          resource.kind === 'plugins' &&
          resource.projectId === projectId &&
          isPluginAt(plugin, resource.pluginId),
        href,
      );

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
