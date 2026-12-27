import { createFileRoute, notFound } from '@tanstack/react-router';
import { roleAllows } from '@texivora/kernel';
import { z } from 'zod';
import { applicationQueryOptions } from '../../../-utils/queries';
import { offeredPlugins, pluginsQueryOptions } from '../../-utils/plugins';
import { renderPlugins } from './route';

const renderPlugin = renderPlugins.forResource('detail');

/** One plugin in full, beside the others. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/plugins/$pluginId',
)({
  validateSearch: z.object({
    /** Whether the plugin is being edited. */
    edit: z.literal(true).optional().catch(undefined),
  }),
  // A failed removal is about the plugin it was for, not the next one opened.
  remountDeps: ({ params }) => params,
  loader: async ({ context, params: { projectId, pluginId } }) => {
    const [projects, plugins] = await Promise.all([
      context.queryClient.ensureQueryData(applicationQueryOptions()),
      context.queryClient.ensureQueryData(pluginsQueryOptions(projectId)),
    ]);
    const project = projects.find(({ id }) => id === projectId);
    const canDesign = project ? roleAllows(project.role, 'design') : false;

    if (!offeredPlugins(plugins, canDesign).some(({ id }) => id === pluginId)) {
      throw notFound();
    }
  },
  ...renderPlugin({ component: '*' }),
});
