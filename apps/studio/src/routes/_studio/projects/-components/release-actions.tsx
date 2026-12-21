import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Download, ExternalLink, RotateCcw } from 'lucide-react';
import { restoreRelease } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import {
  type ReleaseSummary,
  releasesKey,
  releaseUrl,
  siteUrl,
} from '../-utils/releases';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * What can be done with one release: make it live (which publishes the site
 * again if it was unpublished), open its own address and download it.
 */
export function ReleaseActions({
  partId,
  release,
  live,
  published,
  siteSlug,
  sitesUrl,
}: {
  partId: string;
  release: Pick<ReleaseSummary, 'id' | 'number' | 'liveData'>;
  live: boolean;
  /** Version addresses only serve while the site is published. */
  published: boolean;
  siteSlug: string | null;
  sitesUrl: string;
}) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const restore = useMutation({
    mutationFn: () =>
      restoreRelease({ data: { projectId, partId, releaseId: release.id } }),
    onSuccess: async () => {
      notify.success(
        `Release #${release.number} is live`,
        'Auto publish is off, so saving will not replace it.',
      );
      await queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) => notify.error('Rollback failed', cause.message),
  });
  // Only earlier releases carry a version in their address, and one that
  // shows live data has none, as only the live release follows its data.
  const address =
    published && siteSlug && (live || !release.liveData)
      ? live
        ? siteUrl(sitesUrl, siteSlug)
        : releaseUrl(sitesUrl, siteSlug, release.number)
      : undefined;

  return (
    <div className='flex shrink-0 items-center gap-0.5'>
      {!live && siteSlug && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={`Make release #${release.number} live`}
              disabled={restore.isPending}
              className='cursor-pointer'
              onClick={() => restore.mutate()}
            >
              {restore.isPending ? <Spinner /> : <RotateCcw />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Make this release live</TooltipContent>
        </Tooltip>
      )}
      {address && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant='ghost' size='icon-sm' asChild>
              <a
                href={address}
                target='_blank'
                rel='noreferrer'
                aria-label={`Open release #${release.number}`}
                className='cursor-pointer'
              >
                <ExternalLink />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {live
              ? 'Open the live site'
              : 'Open this release at its own address'}
          </TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant='ghost' size='icon-sm' asChild>
            <a
              href={`/api/projects/${projectId}/apps/${partId}/releases/${release.id}/export`}
              download
              aria-label={`Download release #${release.number}`}
              className='cursor-pointer'
            >
              <Download />
            </a>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Download as a zip to host anywhere</TooltipContent>
      </Tooltip>
    </div>
  );
}
