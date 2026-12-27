import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Sparkles } from 'lucide-react';
import { appDraftsQueryOptions } from '../../-utils/app-drafts';
import { useExplorerSearch } from '../explorer';

/** The apps agents built that the person has not decided on yet. */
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
        {shown.map(({ id, name, agent }) => (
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
                title={`Draft by ${agent}`}
              >
                <Sparkles className='size-4 shrink-0' />
                <span className='truncate'>{name}</span>
                <Badge variant='info' className='ml-auto'>
                  Draft
                </Badge>
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
