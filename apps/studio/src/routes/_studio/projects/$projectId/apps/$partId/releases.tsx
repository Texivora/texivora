import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { allReleases, releasesQueryOptions } from '../../../-utils/releases';
import { renderProjectPane } from '../../-layout';

const releasesSearch = z.object({
  release: z.string().uuid().optional().catch(undefined),
  page: z
    .string()
    .regex(/^[a-z0-9/_.-]{1,200}$/)
    .optional()
    .catch(undefined),
});

const renderReleases = renderProjectPane.forResource('releases');

export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/releases',
)({
  validateSearch: releasesSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      releasesQueryOptions(params.projectId, params.partId, allReleases),
    ),
  ...renderReleases({ component: '*' }),
});
