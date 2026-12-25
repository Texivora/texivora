import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const linkClass =
  '-mx-2 flex items-center gap-1 rounded-md px-2 py-1.5 text-sm hover:bg-accent';

/** The site's own pages in Studio, with what each one has. */
export function SiteLinks({
  partId,
  releases,
  domains,
}: {
  partId: string;
  releases: number;
  /** How many domains are connected; nothing where there can be none. */
  domains: number | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const params = { projectId, partId };

  return (
    <nav aria-label='Site' className='border-t pt-2'>
      {domains !== undefined && (
        <Link
          to='/projects/$projectId/apps/$partId/domains'
          params={params}
          className={linkClass}
        >
          <span className='flex-1'>Domains</span>
          <span className='text-muted-foreground'>
            {domains > 0 ? `${domains} connected` : 'Use your own'}
          </span>
          <ChevronRight className='size-4 text-muted-foreground' />
        </Link>
      )}
      <Link
        to='/projects/$projectId/apps/$partId/redirects'
        params={params}
        className={linkClass}
      >
        <span className='flex-1'>Redirects</span>
        <span className='text-muted-foreground'>Keep old links working</span>
        <ChevronRight className='size-4 text-muted-foreground' />
      </Link>
      <Link
        to='/projects/$projectId/apps/$partId/releases'
        params={params}
        className={linkClass}
      >
        <span className='flex-1'>Releases</span>
        <span className='text-muted-foreground'>{releases}</span>
        <ChevronRight className='size-4 text-muted-foreground' />
      </Link>
    </nav>
  );
}
