import { createFileRoute, notFound } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { applicationQueryOptions } from '../../../-utils/queries';
import {
  isPluginAt,
  offeredPlugins,
  pluginSearch,
  pluginsQueryOptions,
} from '../../-utils/plugins';
import { renderPlugins } from './route';

const renderPlugin = renderPlugins.forResource('detail');

/** One plugin in full, beside the others. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/plugins/$pluginId',
)({
  validateSearch: pluginSearch,
  // A failed removal is about the plugin it was for, not the next one opened.
  remountDeps: ({ params }) => params,
  loader: async ({ context, params: { projectId, pluginId } }) => {
    const [projects, plugins] = await Promise.all([
      context.queryClient.ensureQueryData(applicationQueryOptions()),
      context.queryClient.ensureQueryData(pluginsQueryOptions(projectId)),
    ]);
    const project = projects.find(({ id }) => id === projectId);
    const canDesign = project
      ? allowsActions(project.actions, 'workspace.installPlugins')
      : false;
    const canManage = project
      ? allowsActions(project.actions, 'workspace.manageProject')
      : false;
    const found = offeredPlugins(plugins, canDesign).some((plugin) =>
      isPluginAt(plugin, pluginId),
    );

    // Only the browser reads the open packs, which owners see too. The page
    // tells them when it is not one of those either.
    if (!found && !canManage) {
      throw notFound();
    }
  },
  ...renderPlugin({ component: '*' }),
});
