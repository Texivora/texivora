import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Sparkles } from 'lucide-react';
import { appDraftsQueryOptions } from '../../-utils/app-drafts';
import { useExplorerSearch } from '../explorer';

/** What agents built or changed that the person has not decided on yet. */
export function DraftLinks({ projectId }: { projectId: string }) {
  const query = useExplorerSearch();
  const { data: drafts = [] } = useQuery(appDraftsQueryOptions(projectId));
  const shown = drafts.filter(({ name }) =>
    name.toLocaleLowerCase().includes(query),
  );

  if (shown.length === 0) {
    return null;
  }

  return (
    <nav aria-label='Drafts' className='mb-5'>
      <ul>
        {shown.map(({ id, name, agent, appId }) => (
          <li key={id}>
            <Button
              variant='ghost'
              size='sm'
              className='w-full justify-start'
              asChild
            >
              <Link
                to='/projects/$projectId/drafts/$draftId'
                params={{ projectId, draftId: id }}
                activeProps={{ className: 'bg-accent' }}
                title={`${appId ? 'Changes' : 'Draft'} by ${agent}`}
              >
                <Sparkles className='size-4 shrink-0' />
                <span className='truncate'>{name}</span>
                <span className='ml-auto text-xs text-muted-foreground'>
                  {appId ? 'Changes' : 'Draft'}
                </span>
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
