import type { ReleaseSummary as Release } from '../-utils/releases';
import { LiveDot } from './live-dot';
import {
  ReleaseListHeading,
  ReleaseListMeta,
  ReleaseListTitle,
} from './release-list';

/** What the row of a release says about it. */
export function ReleaseSummary({
  release,
  live,
}: {
  release: Release;
  live: boolean;
}) {
  return (
    <>
      <ReleaseListHeading>
        <ReleaseListTitle>Release #{release.number}</ReleaseListTitle>
        {live && <LiveDot>This release is live</LiveDot>}
      </ReleaseListHeading>
      <ReleaseListMeta>
        {release.actorName} ·{' '}
        {release.pageCount === 1 ? '1 page' : `${release.pageCount} pages`}
      </ReleaseListMeta>
      <ReleaseListMeta>
        {new Date(release.createdAt).toLocaleString()}
      </ReleaseListMeta>
    </>
  );
}
