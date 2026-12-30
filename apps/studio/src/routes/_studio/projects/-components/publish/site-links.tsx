import { getRouteApi, Link } from '@tanstack/react-router';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { ChevronRight } from 'lucide-react';
import { useProjectPermission } from '../../-hooks/project-access';
import { useSiteScreens } from '../../-hooks/site-screens';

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
  /** How many there are, once that is known. */
  releases: number | undefined;
  /** How many domains are connected; nothing where there can be none. */
  domains: number | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const canRedirect = useProjectPermission('workspace.editRedirects');
  const screens = useSiteScreens(projectId);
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
      {canRedirect && (
        <Link
          to='/projects/$projectId/apps/$partId/redirects'
          params={params}
          className={linkClass}
        >
          <span className='flex-1'>Redirects</span>
          <span className='text-muted-foreground'>Keep old links working</span>
          <ChevronRight className='size-4 text-muted-foreground' />
        </Link>
      )}
      {screens.map(({ id, key, value: { title, summary } }) => (
        <Link
          key={id}
          to='/projects/$projectId/apps/$partId/site/$screen'
          params={{ ...params, screen: key }}
          className={linkClass}
        >
          <span className='flex-1'>{title}</span>
          <span className='text-muted-foreground'>{summary}</span>
          <ChevronRight className='size-4 text-muted-foreground' />
        </Link>
      ))}
      <Link
        to='/projects/$projectId/apps/$partId/releases'
        params={params}
        className={linkClass}
      >
        <span className='flex-1'>Releases</span>
        {releases === undefined ? (
          <Skeleton className='h-3 w-4' />
        ) : (
          <span className='text-muted-foreground'>{releases}</span>
        )}
        <ChevronRight className='size-4 text-muted-foreground' />
      </Link>
    </nav>
  );
}
