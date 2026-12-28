import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import {
  type CollectionFields,
  type ItemEnvironment,
  type ItemFilter,
  itemTitle,
} from '@texivora/kernel';
import {
  addSampleItems,
  copyLiveItems,
  createCollection,
  createItem,
  deleteCollection,
  deleteItem,
  deleteItems,
  eraseCollectionField,
  getDataActivity,
  getItem,
  listCollections,
  listItems,
  listReleasesUsingField,
  previewCollectionFields,
  publishItem,
  saveCollection,
  saveItem,
  unpublishItem,
} from '../../../../server/functions';
import { withLiveEdit } from './live-edit';
import { withSiteNotice } from './site-notice';

export type ProjectCollection = Awaited<
  ReturnType<typeof listCollections>
>[number];
/** What saving changed fields would do to a collection's live items. */
export type FieldsPreview = Awaited<ReturnType<typeof previewCollectionFields>>;
export type CollectionItem = Awaited<
  ReturnType<typeof listItems>
>['items'][number];
/** A page of items: a search, a sort and a page number. */
/**
 * A collection's view on the Data screen started afresh: no open item or
 * dialog, search, page or sort. Opening another collection starts here.
 */
export const freshView = {
  item: undefined,
  fields: undefined,
  q: undefined,
  page: undefined,
  sort: undefined,
  order: undefined,
} as const;

export type ItemsQuery = {
  search?: string | undefined;
  filters?: ItemFilter[] | undefined;
  sort?: string | undefined;
  direction?: 'asc' | 'desc' | undefined;
  page: number;
  pageSize: number;
};

export function collectionsQueryOptions(projectId: string, partId: string) {
  return queryOptions({
    enabled: !!projectId && !!partId,
    queryKey: ['collections', projectId, partId],
    queryFn: () => listCollections({ data: { projectId, partId } }),
  });
}

/** When one environment's data was last edited and, for live data, published. */
export function dataActivityQueryOptions(
  projectId: string,
  partId: string,
  environment: ItemEnvironment,
) {
  return queryOptions({
    queryKey: ['collections', projectId, partId, 'activity', environment],
    queryFn: () =>
      getDataActivity({ data: { projectId, partId, environment } }),
  });
}

export function itemsQueryOptions(
  projectId: string,
  partId: string,
  collectionId: string,
  environment: ItemEnvironment,
  query: ItemsQuery,
) {
  return queryOptions({
    queryKey: [
      'collections',
      projectId,
      partId,
      collectionId,
      environment,
      'items',
      query,
    ],
    queryFn: () =>
      listItems({
        data: { projectId, partId, collectionId, environment, ...query },
      }),
    // The last page stays in view while the next one loads, but only of the
    // same collection and data: rows of live data must never stand in for
    // development data, where their actions would still write live items.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === collectionId &&
      previousQuery.queryKey[4] === environment
        ? previous
        : undefined,
  });
}

export function itemQueryOptions(
  projectId: string,
  partId: string,
  collectionId: string,
  environment: ItemEnvironment,
  itemId: string,
) {
  return queryOptions({
    queryKey: [
      'collections',
      projectId,
      partId,
      collectionId,
      environment,
      'item',
      itemId,
    ],
    queryFn: () =>
      getItem({
        data: { projectId, partId, collectionId, environment, itemId },
      }),
  });
}

/** Any write can change a project's collections and their items. */
export function reloadCollections(client: QueryClient, projectId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['collections', projectId] }),
    client.invalidateQueries({ queryKey: ['query-preview', projectId] }),
  ]);
}

export function createCollectionMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: createCollection,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function saveCollectionMutationOptions(projectId: string) {
  const mutationFn = withSiteNotice(saveCollection);

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function previewFieldsMutationOptions() {
  return mutationOptions({ mutationFn: previewCollectionFields });
}

/**
 * The releases that use a removed field, checked again each time, since
 * someone may have published since.
 */
export function releasesUsingFieldQueryOptions(
  projectId: string,
  collectionId: string,
  fieldId: string,
) {
  return queryOptions({
    queryKey: ['releases-using-field', projectId, collectionId, fieldId],
    queryFn: () =>
      listReleasesUsingField({ data: { projectId, collectionId, fieldId } }),
    staleTime: 0,
    gcTime: 0,
  });
}

export function eraseFieldMutationOptions(projectId: string) {
  const mutationFn = withSiteNotice(eraseCollectionField);

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function deleteCollectionMutationOptions(projectId: string) {
  const mutationFn = withSiteNotice(deleteCollection);

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

/**
 * Puts a written item where it is open, so that what is done to it next has
 * its new revision before the lists are loaded again.
 */
function keepItem(
  client: QueryClient,
  { projectId, partId }: { projectId: string; partId: string },
  item: Awaited<ReturnType<typeof getItem>>,
) {
  client.setQueryData(
    itemQueryOptions(
      projectId,
      partId,
      item.collectionId,
      item.environment,
      item.id,
    ).queryKey,
    item,
  );
}

export function createItemMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    createItem,
    (input) => input.data.environment ?? 'live',
  );

  return mutationOptions({
    mutationFn,
    onSuccess: (item, { data }, _result, { client }) =>
      keepItem(client, data, item),
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function saveItemMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    withSiteNotice(saveItem),
    (input) => input.data.environment ?? 'live',
  );

  return mutationOptions({
    mutationFn,
    onSuccess: (item, { data }, _result, { client }) =>
      keepItem(client, data, item),
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function publishItemMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    withSiteNotice(publishItem),
    () => 'live',
  );

  return mutationOptions({
    mutationFn,
    onSuccess: (item, { data }, _result, { client }) =>
      keepItem(client, data, item),
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function unpublishItemMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    withSiteNotice(unpublishItem),
    () => 'live',
  );

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function deleteItemMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    withSiteNotice(deleteItem),
    (input) => input.data.environment ?? 'live',
  );

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function deleteItemsMutationOptions(projectId: string) {
  const mutationFn = withLiveEdit(
    projectId,
    withSiteNotice(deleteItems),
    (input) => input.data.environment ?? 'live',
  );

  return mutationOptions({
    mutationFn,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function addSampleItemsMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: addSampleItems,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function copyLiveItemsMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: copyLiveItems,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

/**
 * How an item reads where another item points at it: its title, or its
 * address when it has none, as the server names it in a list.
 */
export function itemLabel(fields: CollectionFields, item: CollectionItem) {
  return itemTitle(fields, item.draft ?? item.published ?? {}) || item.slug;
}

/** Whether an item is a draft, live, or live with changes not yet published. */
export function itemStatus(item: CollectionItem) {
  if (item.publishedRevision === null) {
    return 'draft';
  }

  return item.publishedRevision === item.revision ? 'published' : 'changed';
}

export const itemStatusLabels = {
  draft: 'Draft',
  published: 'Published',
  changed: 'Changes not published',
} as const;
