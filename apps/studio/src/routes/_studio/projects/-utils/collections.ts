import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import {
  createCollection,
  createItem,
  deleteCollection,
  deleteItem,
  listCollections,
  listItems,
  publishItem,
  reorderItems,
  saveCollection,
  saveItem,
  unpublishItem,
} from '../../../../server/functions';

export type ProjectCollection = Awaited<
  ReturnType<typeof listCollections>
>[number];
export type CollectionItem = Awaited<ReturnType<typeof listItems>>[number];

export function collectionsQueryOptions(projectId: string, partId: string) {
  return queryOptions({
    queryKey: ['collections', projectId, partId],
    queryFn: () => listCollections({ data: { projectId, partId } }),
  });
}

export function itemsQueryOptions(
  projectId: string,
  partId: string,
  collectionId: string,
) {
  return queryOptions({
    queryKey: ['collections', projectId, partId, collectionId, 'items'],
    queryFn: () => listItems({ data: { projectId, partId, collectionId } }),
  });
}

/** Any write can change a project's collections and their items. */
function reloadCollections(client: QueryClient, projectId: string) {
  return client.invalidateQueries({ queryKey: ['collections', projectId] });
}

export function createCollectionMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: createCollection,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function saveCollectionMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: saveCollection,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function deleteCollectionMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: deleteCollection,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function createItemMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: createItem,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function saveItemMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: saveItem,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function publishItemMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: publishItem,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function unpublishItemMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: unpublishItem,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function deleteItemMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: deleteItem,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
}

export function reorderItemsMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: reorderItems,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      reloadCollections(client, projectId),
  });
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
