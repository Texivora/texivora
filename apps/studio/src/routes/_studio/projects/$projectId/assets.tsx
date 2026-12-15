import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { assetsQueryOptions } from '../-utils/assets';
import { renderProjectPane } from './-layout';

const renderAssets = renderProjectPane.forResource('assets');

const assetsSearch = z.object({
  /** The image shown in the preview; one that is gone shows an error. */
  preview: z.string().max(100).optional().catch(undefined),
});

/** The project's image library, shared by all of its apps. */
export const Route = createFileRoute('/_studio/projects/$projectId/assets')({
  validateSearch: assetsSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(assetsQueryOptions(params.projectId)),
  ...renderAssets({ component: '*' }),
});
