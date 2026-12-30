import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { z } from 'zod';
import { loadStudioData } from '../../../../-utils/queries';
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
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId, partId } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);

    // Someone who cannot design never sees the releases, or that they exist.
    if (project && !allowsActions(project.actions, 'workspace.publishSite')) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }

    await queryClient.ensureQueryData(
      releasesQueryOptions(projectId, partId, allReleases),
    );
  },
  ...renderReleases({ component: '*' }),
});
