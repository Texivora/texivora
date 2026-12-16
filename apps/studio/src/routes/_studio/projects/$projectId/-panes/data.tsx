import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowUp,
  Database,
  MoreHorizontal,
  Plus,
  Server,
  Settings2,
  Table2,
} from 'lucide-react';
import { useState } from 'react';
import { CollectionDialog } from '../../-components/data/collection-dialog';
import { ItemSheet, itemName } from '../../-components/data/item-sheet';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionNav,
  CollectionNavList,
  CollectionTitle,
  CollectionView,
  DataLayout,
  ItemList,
  ItemRow,
  ItemRowMeta,
  ItemRowTitle,
} from '../../-components/data/layout';
import { useBackendPart } from '../../-hooks/backend-part';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  collectionsQueryOptions,
  itemStatus,
  itemStatusLabels,
  itemsQueryOptions,
  type ProjectCollection,
  reorderItemsMutationOptions,
} from '../../-utils/collections';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  PaneEmpty,
  paneState,
} from '../-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/** The collection the URL names, or the first one. */
function useShownCollection(collections: ProjectCollection[]) {
  const { collection } = dataRoute.useSearch();

  return (
    collections.find((candidate) => candidate.id === collection) ??
    collections[0]
  );
}

/** The project's collections, with a way to add one for those who can. */
function CollectionMenu({
  collections,
  shown,
}: {
  collections: ProjectCollection[];
  shown: ProjectCollection | undefined;
}) {
  const canDesign = useProjectPermission('design');

  return (
    <CollectionNav aria-label='Collections'>
      <CollectionNavList>
        {collections.map((collection) => (
          <li key={collection.id}>
            <Button
              asChild
              size='sm'
              variant='ghost'
              className={cn(
                'w-full justify-start',
                collection.id === shown?.id && 'bg-accent',
              )}
            >
              <Link
                to='.'
                search={(previous) => ({
                  ...previous,
                  collection: collection.id,
                  item: undefined,
                })}
                aria-current={collection.id === shown?.id ? 'page' : undefined}
              >
                <Table2 className='size-4' />
                <span className='truncate'>{collection.name}</span>
              </Link>
            </Button>
          </li>
        ))}
      </CollectionNavList>
      {canDesign && (
        <Button
          asChild
          size='sm'
          variant='ghost'
          className='justify-start text-muted-foreground'
        >
          <Link to='.' search={(previous) => ({ ...previous, fields: 'new' })}>
            <Plus className='size-4' />
            New collection
          </Link>
        </Button>
      )}
    </CollectionNav>
  );
}

/** Moves an item up or down by sending the collection's whole new order. */
function ItemOrderMenu({
  collection,
  itemIds,
  index,
}: {
  collection: ProjectCollection;
  itemIds: string[];
  index: number;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const mutation = useMutation(reorderItemsMutationOptions(projectId));

  function move(offset: number) {
    const order = [...itemIds];
    const [moved] = order.splice(index, 1);

    if (moved) {
      order.splice(index + offset, 0, moved);
      mutation.mutate({
        data: {
          projectId,
          partId: backend?.id ?? '',
          collectionId: collection.id,
          itemIds: order,
        },
      });
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size='icon'
          variant='ghost'
          aria-label='Item actions'
          className='size-7 cursor-pointer'
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuItem
          className='cursor-pointer'
          disabled={index === 0 || mutation.isPending}
          onSelect={() => move(-1)}
        >
          <ArrowUp className='size-4' />
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem
          className='cursor-pointer'
          disabled={index === itemIds.length - 1 || mutation.isPending}
          onSelect={() => move(1)}
        >
          <ArrowDown className='size-4' />
          Move down
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One collection's items, searchable, each opening its form. */
function CollectionItems({ collection }: { collection: ProjectCollection }) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const canDesign = useProjectPermission('design');
  const canEdit = useProjectPermission('content');
  const [query, setQuery] = useState('');
  const { data: items } = useSuspenseQuery(
    itemsQueryOptions(projectId, backend?.id ?? '', collection.id),
  );
  const shown = items.filter((item) =>
    itemName(collection, item).toLowerCase().includes(query.toLowerCase()),
  );
  const itemIds = items.map((item) => item.id);

  return (
    <CollectionView aria-label={collection.name}>
      <CollectionHeader>
        <CollectionTitle>{collection.name}</CollectionTitle>
        <CollectionAddress>/{collection.slug}</CollectionAddress>
        <CollectionActions>
          <Input
            type='search'
            aria-label={`Search ${collection.name}`}
            placeholder='Search'
            className='h-8 w-44'
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {canDesign && (
            <Button asChild size='sm' variant='outline'>
              <Link
                to='.'
                search={(previous) => ({ ...previous, fields: 'edit' })}
              >
                <Settings2 className='size-4' />
                Fields
              </Link>
            </Button>
          )}
          {canEdit && (
            <Button asChild size='sm'>
              <Link
                to='.'
                search={(previous) => ({ ...previous, item: 'new' })}
              >
                <Plus className='size-4' />
                New item
              </Link>
            </Button>
          )}
        </CollectionActions>
      </CollectionHeader>
      {items.length === 0 ? (
        <PaneEmpty
          icon={<Database />}
          title='No items yet'
          description={
            canEdit
              ? `Add the first item to ${collection.name}.`
              : 'Nothing is published here yet.'
          }
        />
      ) : (
        <ItemList aria-label={`${collection.name} items`}>
          {shown.map((item) => {
            const status = itemStatus(item);

            return (
              <ItemRow key={item.id}>
                <ItemRowTitle>
                  <Link
                    to='.'
                    search={(previous) => ({ ...previous, item: item.id })}
                    className='hover:underline'
                  >
                    {itemName(collection, item)}
                  </Link>
                </ItemRowTitle>
                <Badge
                  variant={status === 'published' ? 'default' : 'secondary'}
                >
                  {itemStatusLabels[status]}
                </Badge>
                <ItemRowMeta>{dateFormat.format(item.updatedAt)}</ItemRowMeta>
                {canEdit && query === '' && (
                  <ItemOrderMenu
                    collection={collection}
                    itemIds={itemIds}
                    index={itemIds.indexOf(item.id)}
                  />
                )}
              </ItemRow>
            );
          })}
        </ItemList>
      )}
      <ItemSheet collection={collection} />
    </CollectionView>
  );
}

/** The Backend's collections beside the chosen one's items. */
function Collections() {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const canDesign = useProjectPermission('design');
  const { data: collections } = useSuspenseQuery(
    collectionsQueryOptions(projectId, backend?.id ?? ''),
  );
  const shown = useShownCollection(collections);

  return (
    <>
      {collections.length === 0 ? (
        <PaneEmpty
          icon={<Table2 />}
          title='No collections yet'
          description={
            canDesign
              ? 'A collection holds content such as blog posts, products or team members, for pages to show.'
              : 'The project’s owners and designers have not added any collections.'
          }
        >
          {canDesign && (
            <Button asChild size='sm'>
              <Link
                to='.'
                search={(previous) => ({ ...previous, fields: 'new' })}
              >
                <Plus className='size-4' />
                New collection
              </Link>
            </Button>
          )}
        </PaneEmpty>
      ) : (
        <DataLayout>
          <CollectionMenu collections={collections} shown={shown} />
          {shown && <CollectionItems key={shown.id} collection={shown} />}
        </DataLayout>
      )}
      <CollectionDialog collection={shown} />
    </>
  );
}

/** The collections of the project's Backend, or how to get one. */
const dataState = paneState.createRenderState({
  state: 'default',
  render: function DataPage(props, { composables }) {
    const backend = useBackendPart();
    const canManage = useProjectPermission('manage');

    return (
      <composables.Ref {...props}>
        {backend ? (
          <Collections />
        ) : (
          <PaneEmpty
            icon={<Server />}
            title='No Backend'
            description='Collections live in a Backend, which every app of the project shares.'
          >
            {canManage && (
              <Button asChild size='sm'>
                <Link
                  to='.'
                  search={(previous) => ({ ...previous, panel: 'add-part' })}
                >
                  <Plus className='size-4' />
                  Add a Backend
                </Link>
              </Button>
            )}
          </PaneEmpty>
        )}
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...dataState,
    ...loadingState,
    ...errorState,
  },
});

export const DataPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'data',
  name: 'DataPane',
  title: 'Data',
  subject: 'collections',
});
