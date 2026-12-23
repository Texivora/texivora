import { createFileRoute } from '@tanstack/react-router';
import { pluginsQueryOptions } from '../-utils/plugins';
import { renderProjectPane } from './-layout';

const renderPlugins = renderProjectPane.forResource('plugins');

/** The plugins the project has, and those it can install. */
export const Route = createFileRoute('/_studio/projects/$projectId/plugins')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(pluginsQueryOptions(params.projectId)),
  ...renderPlugins({ component: '*' }),
});
