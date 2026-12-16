import {
  collectionFields,
  collectionName,
  collectionSlug,
  partId,
} from '@texivora/kernel';
import { z } from 'zod';
import { Collections } from '../../services/collections';
import { define } from './define';

// Collections belong to the project's Backend part, whose ID is a UUID or,
// for one made when the project started, 32 hex digits.
const partInput = z.object({ projectId: z.uuid(), partId }).strict();
const collectionInput = partInput.extend({ collectionId: z.uuid() });
const itemInput = collectionInput.extend({ itemId: z.uuid() });
const expectedRevision = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER - 1);
const collectionValues = {
  name: collectionName,
  // Omitted, a new collection's address comes from its name and a saved
  // collection keeps its own.
  slug: collectionSlug.optional(),
  fields: collectionFields,
};
// Values are checked against the collection's fields by the service.
const itemValues = {
  values: z.record(z.string(), z.unknown()),
  // Omitted, the address follows the item's title until it is published.
  slug: collectionSlug.optional(),
};

// A page of items, found by a search over their readable values and sorted
// by one of their own columns or a field's ID.
const maximumItemsPage = 100;
const itemQuery = {
  search: z.string().max(200).optional(),
  sort: z
    .union([z.enum(['position', 'slug', 'createdAt', 'updatedAt']), z.uuid()])
    .optional(),
  direction: z.enum(['asc', 'desc']).optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(1).max(maximumItemsPage).optional(),
};

export const collections = {
  list: define
    .member('collections.list')
    .input(partInput)
    .run(({ projectId, partId }) =>
      Collections.use((service) => service.listCollections(projectId, partId)),
    ),
  get: define
    .member('collection.read')
    .input(collectionInput)
    .run(({ projectId, partId, collectionId }) =>
      Collections.use((service) =>
        service.getCollection(projectId, partId, collectionId),
      ),
    ),
  create: define
    .member('collection.create')
    .input(partInput.extend(collectionValues))
    .run(({ projectId, partId, ...input }) =>
      Collections.use((service) =>
        service.createCollection(projectId, partId, input),
      ),
    ),
  save: define
    .member('collection.save')
    .input(collectionInput.extend({ expectedRevision, ...collectionValues }))
    .run(({ projectId, partId, collectionId, expectedRevision, ...input }) =>
      Collections.use((service) =>
        service.saveCollection(
          projectId,
          partId,
          collectionId,
          expectedRevision,
          input,
        ),
      ),
    ),
  delete: define
    .member('collection.delete')
    .input(collectionInput.extend({ expectedRevision }))
    .run(({ projectId, partId, collectionId, expectedRevision }) =>
      Collections.use((service) =>
        service.deleteCollection(
          projectId,
          partId,
          collectionId,
          expectedRevision,
        ),
      ),
    ),
};

export const items = {
  list: define
    .member('collection_items.list')
    .input(collectionInput.extend(itemQuery))
    .run(({ projectId, partId, collectionId, ...query }) =>
      Collections.use((service) =>
        service.listItems(projectId, partId, collectionId, query),
      ),
    ),
  deleteMany: define
    .member('collection_items.delete')
    .input(
      collectionInput.extend({
        itemIds: z.array(z.uuid()).min(1).max(maximumItemsPage),
      }),
    )
    .run(({ projectId, partId, collectionId, itemIds }) =>
      Collections.use((service) =>
        service.deleteItems(projectId, partId, collectionId, itemIds),
      ),
    ),
  reorder: define
    .member('collection_items.reorder')
    .input(collectionInput.extend({ itemIds: z.array(z.uuid()).max(1000) }))
    .run(({ projectId, partId, collectionId, itemIds }) =>
      Collections.use((service) =>
        service.reorderItems(projectId, partId, collectionId, itemIds),
      ),
    ),
  get: define
    .member('collection_item.read')
    .input(itemInput)
    .run(({ projectId, partId, collectionId, itemId }) =>
      Collections.use((service) =>
        service.getItem(projectId, partId, collectionId, itemId),
      ),
    ),
  create: define
    .member('collection_item.create')
    .input(collectionInput.extend(itemValues))
    .run(({ projectId, partId, collectionId, ...input }) =>
      Collections.use((service) =>
        service.createItem(projectId, partId, collectionId, input),
      ),
    ),
  save: define
    .member('collection_item.save')
    .input(itemInput.extend({ expectedRevision, ...itemValues }))
    .run(
      ({
        projectId,
        partId,
        collectionId,
        itemId,
        expectedRevision,
        ...input
      }) =>
        Collections.use((service) =>
          service.saveItem(
            projectId,
            partId,
            collectionId,
            itemId,
            expectedRevision,
            input,
          ),
        ),
    ),
  publish: define
    .member('collection_item.publish')
    .input(itemInput.extend({ expectedRevision }))
    .run(({ projectId, partId, collectionId, itemId, expectedRevision }) =>
      Collections.use((service) =>
        service.publishItem(
          projectId,
          partId,
          collectionId,
          itemId,
          expectedRevision,
        ),
      ),
    ),
  unpublish: define
    .member('collection_item.unpublish')
    .input(itemInput)
    .run(({ projectId, partId, collectionId, itemId }) =>
      Collections.use((service) =>
        service.unpublishItem(projectId, partId, collectionId, itemId),
      ),
    ),
  delete: define
    .member('collection_item.delete')
    .input(itemInput.extend({ expectedRevision }))
    .run(({ projectId, partId, collectionId, itemId, expectedRevision }) =>
      Collections.use((service) =>
        service.deleteItem(
          projectId,
          partId,
          collectionId,
          itemId,
          expectedRevision,
        ),
      ),
    ),
};
