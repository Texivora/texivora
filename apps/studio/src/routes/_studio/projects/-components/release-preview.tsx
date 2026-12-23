import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { pageRole, rolePages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { useState } from 'react';
import {
  releaseLink,
  releasePages,
  releasePreview,
} from '../-utils/release-preview';
import {
  type ReleaseSummary,
  releaseFilesQueryOptions,
} from '../-utils/releases';
import { LiveDot } from './live-dot';
import { ReleaseActions } from './release-actions';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The page a release serves at a path, named for the page picker. */
function pageLabel(path: string) {
  if (path === 'index.html') {
    return 'Home';
  }

  const role = pageRole.options.find((role) => rolePages[role].file === path);

  if (role) {
    return rolePages[role].name;
  }

  return `/${path.replace(/\/index\.html$/, '')}`;
}

/**
 * One release, working as it was published: its links open its other pages,
 * scroll to sections and open outside addresses in a new tab. Pages render
 * in a sandboxed frame without scripts. The frame shares Studio's origin only
 * so Studio can follow its links; with scripts off, the markup cannot use it.
 */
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
  const navigate = useNavigate();
  // The page whose links Studio follows, once the frame has loaded it.
  const [followed, setFollowed] = useState<string>();
  const files = useQuery(releaseFilesQueryOptions(projectId, partId, release));
  const pages = files.data ? releasePages(files.data.files) : [];
  const current = page && pages.includes(page) ? page : pages[0];
  const html =
    files.data && current
      ? releasePreview(
          files.data.files,
          current,
          // The release's own copy, which outlives the library image.
          (file) =>
            `/api/projects/${projectId}/apps/${partId}/releases/${release.id}/images/${file}`,
        )
      : '';

  function openPage(path: string) {
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, page: path }),
    });
  }

  /** Follows links inside the frame, which cannot navigate on its own. */
  function followLinks(frame: HTMLIFrameElement) {
    const content = frame.contentDocument;

    content?.addEventListener('click', (event) => {
      const anchor =
        event.target instanceof content.defaultView!.Element
          ? event.target.closest('a[href]')
          : null;

      if (!anchor) {
        return;
      }

      event.preventDefault();
      const link = releaseLink(anchor.getAttribute('href') ?? '', pages);

      if (link?.type === 'page') {
        openPage(link.path);
      } else if (link?.type === 'section') {
        content
          .getElementById(link.id)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (link?.type === 'external') {
        window.open(link.href, '_blank', 'noopener,noreferrer');
      }
    });
  }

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
          {pages.length > 1 && current && (
            <Select value={current} onValueChange={openPage}>
              <SelectTrigger
                aria-label='Release page'
                size='sm'
                className='w-40'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pages.map((path) => (
                  <SelectItem key={path} value={path}>
                    {pageLabel(path)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
          <iframe
            title={`Release #${release.number} preview`}
            sandbox='allow-same-origin'
            srcDoc={html}
            onLoad={(event) => {
              followLinks(event.currentTarget);
              setFollowed(html);
            }}
            // A page shows before it has loaded. Until then a click on a link
            // would be lost, so the frame takes none.
            aria-busy={followed !== html}
            className={cn(
              'size-full rounded-md border bg-white',
              followed !== html && 'pointer-events-none',
            )}
          />
        )}
      </div>
    </section>
  );
}
