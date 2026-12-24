import { createFileRoute } from '@tanstack/react-router';
import { pluginsQueryOptions, pluginsSearch } from '../../-utils/plugins';
import { renderProjectPane } from '../-layout';

export const renderPlugins = renderProjectPane.forResource('plugins');

/**
 * The plugins the project has, and those it can install. The one at
 * `plugins/$pluginId` is shown in full beside the others.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/plugins')({
  validateSearch: pluginsSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(pluginsQueryOptions(params.projectId)),
  ...renderPlugins({ component: '*' }),
});
