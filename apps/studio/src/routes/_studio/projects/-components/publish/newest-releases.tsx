import { useSuspenseQuery } from '@tanstack/react-query';
import { useSiteApp } from '../../-hooks/site-app';
import { releasesQueryOptions } from '../../-utils/releases';
import { ReleaseList, ReleaseListItem, ReleaseListLink } from '../release-list';
import { ReleaseSummary } from '../release-summary';
import { ReleaseRowSkeleton } from '../releases-skeleton';

const rows = ['row-1', 'row-2', 'row-3', 'row-4', 'row-5'];

/** A site's last few releases. Each opens on the screen with all of them. */
export function NewestReleases() {
  const { projectId, partId } = useSiteApp();
  const { releases, liveReleaseId } = useSuspenseQuery(
    releasesQueryOptions(projectId, partId, rows.length),
  ).data;

  if (releases.length === 0) {
    return (
      <p className='text-muted-foreground'>
        No releases yet. Each time you publish, one is kept here.
      </p>
    );
  }

  return (
    <ReleaseList className='-mx-2'>
      {releases.map((release) => (
        <ReleaseListItem key={release.id}>
          <ReleaseListLink
            to='/projects/$projectId/apps/$partId/releases'
            params={{ projectId, partId }}
            search={{ release: release.id }}
            className='px-2'
          >
            <ReleaseSummary
              release={release}
              live={release.id === liveReleaseId}
            />
          </ReleaseListLink>
        </ReleaseListItem>
      ))}
    </ReleaseList>
  );
}

/** As many rows as there will be, once that is known. */
export function NewestReleasesSkeleton({
  total = 1,
}: {
  total: number | undefined;
}) {
  return (
    <ol aria-hidden='true' className='-mx-3 space-y-1'>
      {rows.slice(0, total).map((row) => (
        <ReleaseRowSkeleton key={row} />
      ))}
    </ol>
  );
}
