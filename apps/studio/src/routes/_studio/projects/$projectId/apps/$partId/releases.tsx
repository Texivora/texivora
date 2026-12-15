import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ReleasesView } from '../../../-components/releases-view';
import { allReleases, releasesQueryOptions } from '../../../-utils/releases';

const releasesSearch = z.object({
  release: z.string().uuid().optional().catch(undefined),
  page: z
    .string()
    .regex(/^[a-z0-9/_.-]{1,200}$/)
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/releases',
)({
  validateSearch: releasesSearch,
  loader: ({ context, params }) =>
    context.queryClient
      .ensureQueryData(
        releasesQueryOptions(params.projectId, params.partId, allReleases),
      )
      .catch(() => undefined),
  component: Releases,
});

function Releases() {
  const { projectId, partId } = Route.useParams();
  const { release, page } = Route.useSearch();

  return (
    <ReleasesView
      projectId={projectId}
      partId={partId}
      releaseId={release}
      page={page}
    />
  );
}
