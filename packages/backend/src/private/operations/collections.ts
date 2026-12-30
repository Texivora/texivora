import {
  collectionFields,
  collectionName,
  collectionSlug,
  itemEnvironment,
  itemFilters,
  maximumCollections,
  partId,
  sampleItemAmount,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { Applications } from '../../services/applications';
import { Collections } from '../../services/collections';
import { sampleGeneration } from '../../services/sample-data';
import { SiteData } from '../../services/site-data';
import { define } from './define';

// Collections belong to the project's Backend part, whose ID is a UUID or,
// for one made when the project started, 32 hex digits.
const partInput = z.object({ projectId: z.uuid(), partId }).strict();
const collectionInput = partInput.extend({ collectionId: z.uuid() });
// Item operations work on one environment's data, live unless told otherwise.
const dataInput = collectionInput.extend({
  environment: itemEnvironment.default('live'),
});
const itemInput = dataInput.extend({ itemId: z.uuid() });
// Only live items are published.
const liveItemInput = collectionInput.extend({ itemId: z.uuid() });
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

// The date where the person is, for dates that fill in on their own.
const today = z.iso.date().optional();

// A page of items, found by a search over their readable values and sorted
// by one of their own columns or a field's ID.
const maximumItemsPage = 100;
const itemQuery = {
  search: z.string().max(200).optional(),
  // Conditions every item listed meets.
  filters: itemFilters.optional(),
  sort: z
    .union([z.enum(['position', 'slug', 'createdAt', 'updatedAt']), z.uuid()])
    .optional(),
  direction: z.enum(['asc', 'desc']).optional(),
  page: z.number().int().min(1).max(1000).optional(),
  pageSize: z.number().int().min(1).max(maximumItemsPage).optional(),
};

/**
 * A change with what it did to the project's live sites, which show a
 * collection's published items as they are now. The sites are rendered once
 * the change is saved, so a failed render never loses it. `siteUpdate` is
 * null when no site shows the collection or `published` data did not change.
 */
function withSiteUpdate<A extends object | void, E, R>(
  change: Effect.Effect<A, E, R>,
  projectId: string,
  collectionId: string,
  published = true,
) {
  return Effect.gen(function* () {
    const result = yield* change;
    const siteUpdate = published
      ? yield* SiteData.use((service) =>
          service.renderAfterChange(projectId, [collectionId]),
        )
      : null;

    return { ...result, siteUpdate };
  });
}

export const collections = {
  list: define
    .member('collections.list')
    .input(partInput)
    .run(({ projectId, partId }) =>
      Collections.use((service) => service.listCollections(projectId, partId)),
    ),
  activity: define
    .member('collections.activity')
    .input(partInput.extend({ environment: itemEnvironment }))
    .run(({ projectId, partId, environment }) =>
      Collections.use((service) =>
        service.environmentActivity(projectId, partId, environment),
      ),
    ),
  // For changes that were saved without it, in a request of its own.
  updateSites: define
    .member('collections.update_sites')
    .input(
      z.strictObject({
        projectId: z.uuid(),
        collectionIds: z.array(z.uuid()).min(1).max(maximumCollections),
      }),
    )
    .run(({ projectId, collectionIds }) =>
      Effect.gen(function* () {
        yield* Applications.use((service) =>
          service.requireApplication(projectId, 'editor.editItems'),
        );

        return yield* SiteData.use((service) =>
          service.renderAfterChange(projectId, collectionIds),
        );
      }),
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
      withSiteUpdate(
        Collections.use((service) =>
          service.saveCollection(
            projectId,
            partId,
            collectionId,
            expectedRevision,
            input,
          ),
        ),
        projectId,
        collectionId,
      ),
    ),
  preview: define
    .member('collection.preview')
    .input(collectionInput.extend({ fields: collectionFields }))
    .run(({ projectId, partId, collectionId, fields }) =>
      Collections.use((service) =>
        service.previewFields(projectId, partId, collectionId, { fields }),
      ),
    ),
  eraseField: define
    .member('collection.erase_field')
    .input(collectionInput.extend({ fieldId: z.uuid(), expectedRevision }))
    .run(({ projectId, partId, collectionId, fieldId, expectedRevision }) =>
      withSiteUpdate(
        Collections.use((service) =>
          service.eraseField(
            projectId,
            partId,
            collectionId,
            fieldId,
            expectedRevision,
          ),
        ),
        projectId,
        collectionId,
      ),
    ),
  delete: define
    .member('collection.delete')
    .input(collectionInput.extend({ expectedRevision }))
    .run(({ projectId, partId, collectionId, expectedRevision }) =>
      withSiteUpdate(
        Collections.use((service) =>
          service.deleteCollection(
            projectId,
            partId,
            collectionId,
            expectedRevision,
          ),
        ),
        projectId,
        collectionId,
      ),
    ),
};

export const items = {
  list: define
    .member('collection_items.list')
    .input(dataInput.extend(itemQuery))
    .run(({ projectId, partId, collectionId, environment, ...query }) =>
      Collections.use((service) =>
        service.listItems(projectId, partId, collectionId, environment, query),
      ),
    ),
  deleteMany: define
    .member('collection_items.delete')
    .input(
      dataInput.extend({
        itemIds: z.array(z.uuid()).min(1).max(maximumItemsPage),
      }),
    )
    .run(({ projectId, partId, collectionId, environment, itemIds }) =>
      withSiteUpdate(
        Collections.use((service) =>
          service.deleteItems(
            projectId,
            partId,
            collectionId,
            environment,
            itemIds,
          ),
        ),
        projectId,
        collectionId,
        environment === 'live',
      ),
    ),
  reorder: define
    .member('collection_items.reorder')
    .input(dataInput.extend({ itemIds: z.array(z.uuid()).max(1000) }))
    .run(({ projectId, partId, collectionId, environment, itemIds }) =>
      Collections.use((service) =>
        service.reorderItems(
          projectId,
          partId,
          collectionId,
          environment,
          itemIds,
        ),
      ),
    ),
  sample: define
    .member('collection_items.sample')
    .input(
      collectionInput.extend({
        count: sampleItemAmount,
        ...sampleGeneration.shape,
      }),
    )
    .run(({ projectId, partId, collectionId, count, ...generation }) =>
      Collections.use((service) =>
        service.addSampleItems(
          projectId,
          partId,
          collectionId,
          count,
          generation,
        ),
      ),
    ),
  copy: define
    .member('collection_items.copy')
    .input(collectionInput)
    .run(({ projectId, partId, collectionId }) =>
      Collections.use((service) =>
        service.copyLiveItems(projectId, partId, collectionId),
      ),
    ),
  get: define
    .member('collection_item.read')
    .input(itemInput)
    .run(({ projectId, partId, collectionId, environment, itemId }) =>
      Collections.use((service) =>
        service.getItem(projectId, partId, collectionId, environment, itemId),
      ),
    ),
  create: define
    .member('collection_item.create')
    .input(dataInput.extend({ ...itemValues, today }))
    .run(({ projectId, partId, collectionId, environment, ...input }) =>
      Collections.use((service) =>
        service.createItem(projectId, partId, collectionId, environment, input),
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
        environment,
        itemId,
        expectedRevision,
        ...input
      }) =>
        withSiteUpdate(
          Collections.use((service) =>
            service.saveItem(
              projectId,
              partId,
              collectionId,
              environment,
              itemId,
              expectedRevision,
              input,
            ),
          ),
          projectId,
          collectionId,
          environment === 'live' && input.slug !== undefined,
        ),
    ),
  publish: define
    .member('collection_item.publish')
    .input(liveItemInput.extend({ expectedRevision, today }))
    .run(
      ({ projectId, partId, collectionId, itemId, expectedRevision, today }) =>
        withSiteUpdate(
          Collections.use((service) =>
            service.publishItem(
              projectId,
              partId,
              collectionId,
              itemId,
              expectedRevision,
              today,
            ),
          ),
          projectId,
          collectionId,
        ),
    ),
  unpublish: define
    .member('collection_item.unpublish')
    .input(liveItemInput)
    .run(({ projectId, partId, collectionId, itemId }) =>
      withSiteUpdate(
        Collections.use((service) =>
          service.unpublishItem(projectId, partId, collectionId, itemId),
        ),
        projectId,
        collectionId,
      ),
    ),
  delete: define
    .member('collection_item.delete')
    .input(itemInput.extend({ expectedRevision }))
    .run(
      ({
        projectId,
        partId,
        collectionId,
        environment,
        itemId,
        expectedRevision,
      }) =>
        withSiteUpdate(
          Collections.use((service) =>
            service.deleteItem(
              projectId,
              partId,
              collectionId,
              environment,
              itemId,
              expectedRevision,
            ),
          ),
          projectId,
          collectionId,
          environment === 'live',
        ),
    ),
};
