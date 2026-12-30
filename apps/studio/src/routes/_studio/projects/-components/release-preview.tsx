import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import {
  type ReleaseSummary,
  releaseFilesQueryOptions,
} from '../-utils/releases';
import { LiveDot } from './live-dot';
import { ReleaseActions } from './release-actions';
import {
  ReleaseDetail,
  ReleaseDetailActions,
  ReleaseDetailBar,
  ReleaseDetailSite,
} from './releases-layout';
import {
  SitePagePicker,
  SitePreview,
  SitePreviewSkeleton,
} from './site-preview';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** One release, working as it was published. */
export function ReleasePreview({
  partId,
  release,
  live,
  published,
  siteSlug,
  sitesUrl,
  page,
}: {
  partId: string;
  release: ReleaseSummary;
  live: boolean;
  published: boolean;
  siteSlug: string | null;
  sitesUrl: string;
  page: string | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const files = useQuery(releaseFilesQueryOptions(projectId, partId, release));

  return (
    <ReleaseDetail aria-labelledby='release-heading'>
      <ReleaseDetailBar>
        <h2 id='release-heading' className='text-sm font-semibold'>
          Release #{release.number}
        </h2>
        {live && <LiveDot>This release is live</LiveDot>}
        <ReleaseDetailActions>
          {/* Every site has error pages too, so there is always a choice. */}
          {files.isPending && <Skeleton className='h-8 w-40' />}
          {files.data && (
            <SitePagePicker
              label='Release page'
              files={files.data.files}
              page={page}
            />
          )}
          <ReleaseActions
            partId={partId}
            release={release}
            live={live}
            published={published}
            siteSlug={siteSlug}
            sitesUrl={sitesUrl}
          />
        </ReleaseDetailActions>
      </ReleaseDetailBar>
      <ReleaseDetailSite>
        {files.isPending && (
          <SitePreviewSkeleton role='status' aria-label='Loading the release' />
        )}
        {files.isError && (
          <div role='alert' className='space-y-2 text-sm'>
            <p>Unable to load this release.</p>
            <Button size='sm' onClick={() => void files.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {files.data && (
          <SitePreview
            title={`Release #${release.number} preview`}
            files={files.data.files}
            page={page}
            // The release's own copies, which outlive those of the project.
            fileSrc={(file) =>
              `/api/projects/${projectId}/apps/${partId}/releases/${release.id}/files/${file}`
            }
          />
        )}
      </ReleaseDetailSite>
    </ReleaseDetail>
  );
}
