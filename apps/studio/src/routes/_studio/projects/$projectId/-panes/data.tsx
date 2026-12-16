import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useMatch, useParams } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import {
  Plus,
  SearchX,
  Server,
  Settings2,
  Table2,
  TriangleAlert,
} from 'lucide-react';
import { CollectionDialog } from '../../-components/data/collection-dialog';
import { CollectionMenu } from '../../-components/data/collection-menu';
import {
  DataEnvironmentSwitch,
  DevelopmentDataMenu,
} from '../../-components/data/development-data';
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
import { QueryView } from '../../-components/query/query-view';
import { VariableQueryView } from '../../-components/query/variable-query-view';
import { useBackendPart } from '../../-hooks/backend-part';
import {
  useCanEditItems,
  useItemEnvironment,
} from '../../-hooks/item-environment';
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

/**
 * The collection the path names, or the first one at `data` itself. A named
 * collection that is not there is `missing`, rather than another shown.
 */
function useShownCollection(collections: ProjectCollection[]) {
  const { collectionId } = useParams({ strict: false });

  if (collectionId === undefined) {
    return { shown: collections[0], missing: false };
  }

  const shown = collections.find((candidate) => candidate.id === collectionId);

  return { shown, missing: shown === undefined };
}

/** One collection's items in a table, each opening its form. */
function CollectionItems({ collection }: { collection: ProjectCollection }) {
  const canDesign = useProjectPermission('design');
  const environment = useItemEnvironment();
  const canEdit = useCanEditItems(environment);

  return (
    <CollectionView aria-label={collection.name}>
      <CollectionHeader>
        <CollectionTitle>{collection.name}</CollectionTitle>
        <CollectionAddress>/{collection.slug}</CollectionAddress>
        <CollectionActions>
          <DataEnvironmentSwitch />
          {environment === 'development' && (
            <DevelopmentDataMenu collection={collection} />
          )}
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
  const { shown, missing } = useShownCollection(collections);
  const scratch = useMatch({
    from: '/_studio/projects/$projectId/data/query',
    shouldThrow: false,
  });
  const variable = useMatch({
    from: '/_studio/projects/$projectId/data/variables/$variableId',
    shouldThrow: false,
  });
  const querying = scratch ?? variable;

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
          <CollectionMenu
            collections={collections}
            shown={querying ? undefined : shown}
          />
          {scratch && <QueryView />}
          {variable && <VariableQueryView />}
          {!querying && shown && (
            <CollectionItems key={shown.id} collection={shown} />
          )}
          {!querying && missing && (
            <PaneEmpty
              icon={<SearchX />}
              title='Collection not found'
              description='It may have been deleted, or the link is wrong.'
            >
              <Button asChild size='sm' variant='outline'>
                <Link to='/projects/$projectId/data' params={{ projectId }}>
                  Show all collections
                </Link>
              </Button>
            </PaneEmpty>
          )}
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
