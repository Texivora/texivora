import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { pluginsQueryOptions } from '../../-utils/plugins';
import { renderProjectPane } from '../-layout';

const renderPlugins = renderProjectPane.forResource('plugins');

/** How the plugins are listed; the one shown in full is named by the path. */
const pluginsSearch = z.object({
  /** A search through the plugins' names and descriptions. */
  q: z.string().max(200).optional().catch(undefined),
  show: z.enum(['installed', 'available']).optional().catch(undefined),
  /** By name from A to Z, unless it says otherwise. */
  sort: z.enum(['name-desc', 'installed']).optional().catch(undefined),
});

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
