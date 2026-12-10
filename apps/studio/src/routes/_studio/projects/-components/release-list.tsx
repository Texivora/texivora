import { Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import type { ReleaseSummary } from '../-utils/releases';

/** Every release of a project, newest first, each opening its preview. */
export function ReleaseList({
  releases,
  liveReleaseId,
  selectedId,
}: {
  releases: ReleaseSummary[];
  liveReleaseId: string | null;
  selectedId: string | undefined;
}) {
  return (
    <ol aria-label='Releases' className='space-y-1'>
      {releases.map((release) => (
        <li key={release.id}>
          <Link
            to='.'
            search={(previous) => ({
              ...previous,
              release: release.id,
              page: undefined,
            })}
            aria-current={release.id === selectedId ? 'true' : undefined}
            className={cn(
              'flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-3 py-2 text-left text-sm hover:bg-accent',
              release.id === selectedId && 'bg-accent',
            )}
          >
            <span className='flex items-center justify-between gap-2'>
              <span className='font-medium'>Release #{release.number}</span>
              {release.id === liveReleaseId && (
                <Badge variant='outline'>Live</Badge>
              )}
            </span>
            <span className='truncate text-xs text-muted-foreground'>
              {release.actorName} ·{' '}
              {release.pageCount === 1
                ? '1 page'
                : `${release.pageCount} pages`}
            </span>
            <span className='text-xs text-muted-foreground'>
              {new Date(release.createdAt).toLocaleString()}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
