import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { useStudioTabs } from '../../../../-components/tabs/state';
import { notify } from '../../../../-utils/notify';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  deletePluginMutationOptions,
  installForWorkspaceMutationOptions,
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
  return useMutation({
    ...removePluginMutationOptions(),
    onSuccess: () => notify.success(`Removed ${name}`),
    onError: (cause) => notify.error(`${name} was not removed`, cause.message),
  });
}

/** Installs a plugin in every project of the workspace, if the person can. */
export function useInstallForWorkspace(plugin: ProjectPlugin) {
  const { projectId } = projectRoute.useParams();
  const canManage = useProjectPermission('workspace.manageProject');
  const { id, name, installation, offeredToAll } = plugin;
  const install = useMutation({
    ...installForWorkspaceMutationOptions(projectId),
    onSuccess: () => notify.success(`Installed ${name} in all projects`),
    onError: (cause) =>
      notify.error(`${name} was not installed`, cause.message),
  });

  return {
    canInstall: canManage && offeredToAll && !installation?.forWorkspace,
    isPending: install.isPending,
    install: () => install.mutate(id),
  };
}

/** Whether the person can remove the plugin from where it is installed. */
export function useCanRemove({ installation }: ProjectPlugin) {
  const canDesign = useProjectPermission('workspace.installPlugins');
  const canManage = useProjectPermission('workspace.manageProject');

  return installation?.forWorkspace
    ? canManage
    : canDesign && installation !== undefined;
}
