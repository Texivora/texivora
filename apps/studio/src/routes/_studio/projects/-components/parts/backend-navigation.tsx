import { useQuery } from '@tanstack/react-query';
import { Link, useMatch } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Plus, Table2 } from 'lucide-react';
import { use } from 'react';
import { collectionsQueryOptions, freshView } from '../../-utils/collections';
import { collectionDragType } from '../editor/canvas/content-drop';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupHeading,
  ExplorerGroupTrigger,
  ExplorerProjectContext,
  useExplorerSearch,
} from '../explorer';

export function BackendNavigation({
  partId,
  canCreate,
}: {
  partId: string;
  canCreate: boolean;
}) {
  const projectId = use(ExplorerProjectContext);
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });
  const env =
    data?.params.projectId === projectId ? data.search.env : undefined;
  const collections = useQuery(collectionsQueryOptions(projectId, partId));
  const query = useExplorerSearch();
  const shown = collections.data?.filter((item) =>
    item.name.toLocaleLowerCase().includes(query),
  );

  return (
    <ExplorerGroup groupId={`${partId}:data`}>
      <ExplorerGroupHeading>
        <ExplorerGroupTrigger
          aria-label='Toggle Data'
          className='w-6 flex-none px-0'
        />
        <Button
          variant='ghost'
          size='sm'
          className='min-w-0 flex-1 justify-start px-1 text-xs'
          asChild
        >
          <Link
            to='/projects/$projectId/data'
            params={{ projectId }}
            search={{ env }}
          >
            <Table2 className='size-3.5' />
            Data
          </Link>
        </Button>
        {canCreate && (
          <Button variant='ghost' size='icon-xs' asChild>
            <Link
              aria-label='Add collection'
              to='/projects/$projectId/data'
              params={{ projectId }}
              search={{ env, fields: 'new' }}
            >
              <Plus />
            </Link>
          </Button>
        )}
      </ExplorerGroupHeading>
      <ExplorerGroupContent>
        {shown?.map((collection) => (
          <Button
            key={collection.id}
            variant='ghost'
            size='sm'
            asChild
            className='w-full justify-start text-xs'
          >
            <Link
              to='/projects/$projectId/data/$collectionId'
              params={{ projectId, collectionId: collection.id }}
              search={{ ...freshView, env }}
              activeProps={{ className: 'bg-accent' }}
              draggable={canCreate}
              onDragStart={(event) => {
                if (canCreate) {
                  event.dataTransfer.setData(collectionDragType, collection.id);
                  event.dataTransfer.effectAllowed = 'copy';
                }
              }}
            >
              <Table2 className='size-3.5 shrink-0' />
              <span className='truncate'>{collection.name}</span>
            </Link>
          </Button>
        ))}
        {collections.isError && (
          <Button
            variant='ghost'
            size='sm'
            onClick={() => void collections.refetch()}
          >
            Retry collections
          </Button>
        )}
        {collections.isPending && (
          <p className='p-2 text-xs text-muted-foreground'>
            Loading collections…
          </p>
        )}
        {collections.isSuccess && shown?.length === 0 && (
          <p className='p-2 text-xs text-muted-foreground'>
            {query
              ? 'No matching collections.'
              : 'Create a collection to start.'}
          </p>
        )}
      </ExplorerGroupContent>
    </ExplorerGroup>
  );
}
