import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  type ReleaseSummary,
  releaseFilesQueryOptions,
} from '../-utils/releases';
import { LiveDot } from './live-dot';
import { ReleaseActions } from './release-actions';
import { SitePagePicker, SitePreview } from './site-preview';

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
    <section
      aria-labelledby='release-heading'
      className='flex h-full min-h-0 flex-col'
    >
      <div className='flex flex-wrap items-center gap-2 border-b px-4 py-2'>
        <h2 id='release-heading' className='text-sm font-semibold'>
          Release #{release.number}
        </h2>
        {live && <LiveDot>This release is live</LiveDot>}
        <div className='ml-auto flex items-center gap-2'>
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
        </div>
      </div>
      <div className='min-h-0 flex-1 bg-muted/40 p-4'>
        {files.isPending && (
          <div className='flex h-full items-center justify-center'>
            <Spinner />
          </div>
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
            // The release's own copy, which outlives the library image.
            imageSrc={(file) =>
              `/api/projects/${projectId}/apps/${partId}/releases/${release.id}/images/${file}`
            }
          />
        )}
      </div>
    </section>
  );
}
