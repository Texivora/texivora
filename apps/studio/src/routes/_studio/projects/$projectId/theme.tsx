import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { themeQueryOptions } from '../-utils/theme';
import { renderProjectPane } from './-layout';

const renderTheme = renderProjectPane.forResource('theme');

const themeSearch = z.object({
  /** The theme an agent proposed, opened in the import steps. */
  proposal: z.uuid().optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/projects/$projectId/theme')({
  validateSearch: themeSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(themeQueryOptions(params.projectId)),
  ...renderTheme({ component: '*' }),
});
