import { createFileRoute } from '@tanstack/react-router';
import { themeQueryOptions } from '../-utils/theme';
import { renderProjectPane } from './-layout';

const renderTheme = renderProjectPane.forResource('theme');

export const Route = createFileRoute('/_studio/projects/$projectId/theme')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(themeQueryOptions(params.projectId)),
  ...renderTheme({ component: '*' }),
});
