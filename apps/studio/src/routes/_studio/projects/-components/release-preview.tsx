import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Spinner } from '@texivora/ui/components/spinner';
import { releasePages, releasePreview } from '../-utils/release-preview';
import {
  type ReleaseSummary,
  releaseFilesQueryOptions,
} from '../-utils/releases';
import { ReleaseActions } from './release-actions';

/** The page a release serves at a path, named for the page picker. */
function pageLabel(path: string) {
  if (path === 'index.html') {
    return 'Home';
  }

  if (path === '404.html') {
    return 'Not found';
  }

  return `/${path.replace(/\/index\.html$/, '')}`;
}

/**
 * A read-only look at one release, exactly as it was published. The pages
 * render in a frame with every sandbox permission off, so published markup
 * cannot run scripts or reach Studio.
 */
export function ReleasePreview({
  projectId,
  release,
  live,
  published,
  siteSlug,
  sitesUrl,
  page,
}: {
  projectId: string;
  release: ReleaseSummary;
  live: boolean;
  published: boolean;
  siteSlug: string | null;
  sitesUrl: string;
  page: string | undefined;
}) {
  const navigate = useNavigate();
  const files = useQuery(releaseFilesQueryOptions(projectId, release.id));
  const pages = files.data ? releasePages(files.data.files) : [];
  const current = page && pages.includes(page) ? page : pages[0];
  const html =
    files.data && current ? releasePreview(files.data.files, current) : '';

  return (
    <section
      aria-labelledby='release-heading'
      className='flex h-full min-h-0 flex-col'
    >
      <div className='flex flex-wrap items-center gap-2 border-b px-4 py-2'>
        <h2 id='release-heading' className='text-sm font-semibold'>
          Release #{release.number}
        </h2>
        {live && <Badge variant='outline'>Live</Badge>}
        <div className='ml-auto flex items-center gap-2'>
          {pages.length > 1 && current && (
            <Select
              value={current}
              onValueChange={(value) =>
                void navigate({
                  to: '.',
                  search: (previous) => ({ ...previous, page: value }),
                })
              }
            >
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
            projectId={projectId}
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
            sandbox=''
            srcDoc={html}
            className='size-full rounded-md border bg-white'
          />
        )}
      </div>
    </section>
  );
}
