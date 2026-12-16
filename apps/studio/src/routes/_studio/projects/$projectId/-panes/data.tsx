import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Plus, Server, Settings2, Table2, TriangleAlert } from 'lucide-react';
import { CollectionDialog } from '../../-components/data/collection-dialog';
import { CollectionMenu } from '../../-components/data/collection-menu';
import { ItemPanel } from '../../-components/data/item-panel';
import { ItemsTable } from '../../-components/data/items-table';
import {
  CollectionActions,
  CollectionAddress,
  CollectionBody,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
  DataLayout,
  ItemsArea,
} from '../../-components/data/layout';
import { DataSkeleton } from '../../-components/data/skeletons';
import { useBackendPart } from '../../-hooks/backend-part';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  collectionsQueryOptions,
  type ProjectCollection,
} from '../../-utils/collections';
import {
  defineResourceLayout,
  PaneEmpty,
  PaneRetry,
  paneState,
} from '../-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

/** The collection the URL names, or the first one. */
function useShownCollection(collections: ProjectCollection[]) {
  const { collection } = dataRoute.useSearch();

  return (
    collections.find((candidate) => candidate.id === collection) ??
    collections[0]
  );
}

/** One collection's items in a table, each opening its form. */
function CollectionItems({ collection }: { collection: ProjectCollection }) {
  const canDesign = useProjectPermission('design');
  const canEdit = useProjectPermission('content');

  return (
    <CollectionView aria-label={collection.name}>
      <CollectionHeader>
        <CollectionTitle>{collection.name}</CollectionTitle>
        <CollectionAddress>/{collection.slug}</CollectionAddress>
        <CollectionActions>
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
      <CollectionBody>
        <ItemsArea>
          <ItemsTable collection={collection} />
        </ItemsArea>
        <ItemPanel collection={collection} />
      </CollectionBody>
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

/** The screen's own shape while its collections load. */
const dataLoadingState = paneState.createRenderState({
  state: 'Loading',
  render: function DataLoading(
    { actions: _actions, ...props },
    { composables },
  ) {
    return (
      <composables.Ref {...props}>
        <DataSkeleton />
      </composables.Ref>
    );
  },
});

/** Why the collections could not load, in the middle of the screen. */
const dataErrorState = paneState.createRenderState({
  state: 'Error',
  render: function DataError({ actions: _actions, ...props }, { composables }) {
    return (
      <composables.Ref {...props}>
        <Empty role='alert'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <TriangleAlert />
            </EmptyMedia>
            <EmptyTitle>The collections could not be loaded</EmptyTitle>
            <EmptyDescription>
              Check your connection and try again.
            </EmptyDescription>
          </EmptyHeader>
          <PaneRetry />
        </Empty>
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...dataState,
    ...dataLoadingState,
    ...dataErrorState,
  },
});

export const DataPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'data',
  name: 'DataPane',
  title: 'Data',
  subject: 'collections',
});
