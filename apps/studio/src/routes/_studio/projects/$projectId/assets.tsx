import { createFileRoute } from '@tanstack/react-router';
import { assetsQueryOptions } from '../-utils/assets';
import { renderProjectPane } from './-layout';

const renderAssets = renderProjectPane.forResource('assets');

/** The project's image library, shared by all of its apps. */
export const Route = createFileRoute('/_studio/projects/$projectId/assets')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(assetsQueryOptions(params.projectId)),
  ...renderAssets({ component: '*' }),
});
