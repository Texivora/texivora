import {
  applications,
  auditEvents,
  backgroundJobItems,
  backgroundJobs,
  collectionItems,
  projectCollections,
  projectParts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  type ApplicationPermission,
  autofilledValues,
  CollectionConflictError,
  type CollectionField,
  type CollectionFields,
  CollectionInUseError,
  CollectionLimitError,
  CollectionSlugTakenError,
  changedFields,
  collectionFields,
  collectionName,
  collectionSlug,
  convertItemValue,
  FieldCollectionMissingError,
  filterTakesValue,
  freeSlug,
  type ItemEnvironment,
  type ItemFilter,
  ItemIncompleteError,
  ItemReferenceMissingError,
  ItemSlugTakenError,
  type ItemValue,
  type ItemValues,
  itemFilterOperators,
  itemReferences,
  itemSlugBase,
  itemValues,
  maximumCollectionItems,
  maximumCollections,
  maximumFormattedText,
  maximumItemValuesSize,
  missingRequiredFields,
  newlyRequiredFields,
  PayloadTooLargeError,
  type ReferencedItem,
  type RetiredCollectionFields,
  RevisionConflictError,
  readItemValues,
  referencedCollections,
  retiredCollectionFields,
  retiredValues,
  retireFields,
  SampleGenerationError,
  sampleItemAmount,
  sampleItemCount,
  sampleItemValues,
  slugFromName,
  storedCollectionFields,
} from '@texivora/kernel';
import {
  and,
  asc,
  type Column,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { Context, Effect, Exit, Layer } from 'effect';
import { Config } from '../config/config';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { SampleJobControl } from './job-control';
import { hasProjectPermission } from './ownership';
import { blockSampleRequests, reserveSampleRequest } from './provider-budget';
import { generateSampleValues, sampleGeneration } from './sample-data';
import { SampleRateLimit } from './sample-rate-limit';

type CollectionInput = { name: unknown; slug?: unknown; fields: unknown };
type ItemInput = { values: unknown; slug?: unknown };

/** The date where the person is, or in UTC when it was not sent. */
function dateOfToday(today: string | undefined) {
  return today ?? new Date().toISOString().slice(0, 10);
}

type ItemSort = 'position' | 'slug' | 'createdAt' | 'updatedAt' | (string & {});
export type ItemQuery = {
  search?: string | undefined;
  filters?: ItemFilter[] | undefined;
  sort?: ItemSort | undefined;
  direction?: 'asc' | 'desc' | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
};

/** The project's Backend part, while it is not archived. */
function activeBackendPart(projectId: string, partId: string) {
  return sql`EXISTS (SELECT 1 FROM project_parts WHERE id = ${partId} AND application_id = ${projectId} AND kind = 'backend' AND archived_at IS NULL)`;
}

function activeCollection(projectId: string, partId: string, id: string) {
  return sql`EXISTS (SELECT 1 FROM project_collections WHERE id = ${id} AND application_id = ${projectId} AND part_id = ${partId} AND deleted_at IS NULL)`;
}

/** The item with this ID in a collection's data in one environment. */
function itemMatches(
  collectionId: string,
  environment: ItemEnvironment,
  itemId: string,
) {
  return and(
    eq(collectionItems.id, itemId),
    eq(collectionItems.collectionId, collectionId),
    eq(collectionItems.environment, environment),
  );
}

/**
 * Whether an item is still in a collection's data in one environment, at
 * `revision` when one is given.
 */
function itemExists(
  collectionId: string,
  environment: ItemEnvironment,
  itemId: string,
  revision?: number,
) {
  const atRevision =
    revision === undefined ? sql`` : sql` AND revision = ${revision}`;

  return sql`EXISTS (SELECT 1 FROM collection_items WHERE id = ${itemId} AND collection_id = ${collectionId} AND environment = ${environment}${atRevision} AND deleted_at IS NULL)`;
}

/**
 * Whether every image, page and item an item points at is still in the
 * project. Items it points at are in its own data, live or development.
 */
function referencesExist(
  projectId: string,
  environment: ItemEnvironment,
  references: {
    assetIds: string[];
    pageIds: string[];
    items: ReferencedItem[];
  },
) {
  return sql`NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(references.assetIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_assets WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(references.pageIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(references.items)}) target WHERE NOT EXISTS (SELECT 1 FROM collection_items JOIN project_collections ON project_collections.id = collection_items.collection_id WHERE collection_items.id = target.value ->> '$.itemId' AND collection_items.collection_id = target.value ->> '$.collectionId' AND collection_items.environment = ${environment} AND collection_items.application_id = ${projectId} AND collection_items.deleted_at IS NULL AND project_collections.deleted_at IS NULL))`;
}

/** Whether every collection reference fields point at is in the project. */
function collectionsExist(projectId: string, collectionIds: string[]) {
  return sql`NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(collectionIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_collections WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL))`;
}

/** Other collections of the project whose reference fields point at this one. */
function referencesTo(projectId: string, collectionId: string) {
  return sql`SELECT other.name FROM project_collections AS other WHERE other.application_id = ${projectId} AND other.id <> ${collectionId} AND other.deleted_at IS NULL AND EXISTS (SELECT 1 FROM json_each(other.fields) AS field WHERE field.value ->> '$.type' = 'reference' AND field.value ->> '$.collectionId' = ${collectionId})`;
}

/** Addresses in use that `base` or a numbered form of it could clash with. */
function slugsLike(column: SQL, base: string) {
  return or(sql`${column} = ${base}`, sql`${column} LIKE ${`${base}-%`}`);
}

// Read leniently: a collection saved before fields were required has none.
function parseFields(stored: string) {
  return storedCollectionFields.parse(JSON.parse(stored));
}

function parseRetiredFields(stored: string) {
  return retiredCollectionFields.parse(JSON.parse(stored));
}

/** A stored collection with its fields and removed fields read. */
function presentCollection(record: typeof projectCollections.$inferSelect) {
  return {
    ...record,
    fields: parseFields(record.fields),
    retiredFields: parseRetiredFields(record.retiredFields),
  };
}

export type SavedCollection = ReturnType<typeof presentCollection>;

/** The fields a collection's stored values were written for, removed ones too. */
export function knownFields({
  fields,
  retiredFields,
}: Pick<SavedCollection, 'fields' | 'retiredFields'>) {
  return [...fields, ...retiredFields.map(({ field }) => field)];
}

/** Where a field's value sits in an item's stored values. */
function valuePath(fieldId: string) {
  return `$."${fieldId}"`;
}

/** One field's stored value in an item's values as JSON, if it has one. */
function storedValue(values: string | null, fieldId: string): unknown {
  if (values === null) {
    return undefined;
  }

  return (JSON.parse(values) as Record<string, unknown>)[fieldId] ?? undefined;
}

/**
 * What a stored value becomes in a changed field: `undefined` when it stays
 * as it is, `null` when it cannot be converted and is removed.
 */
function conversion(
  value: unknown,
  field: CollectionField,
  previous: CollectionField,
) {
  if (value === undefined) {
    return undefined;
  }

  const next = convertItemValue(value, field, previous);

  if (JSON.stringify(next) === JSON.stringify(value)) {
    return undefined;
  }

  return next ?? null;
}

/**
 * A changed field's new values in one item, found by its ID `i` and
 * environment `e`: `d` for the draft, `p` for the published copy.
 */
type FieldConversion = {
  i: string;
  e: ItemEnvironment;
  d?: ItemValue | null;
  p?: ItemValue | null;
};

/** A field as it is saved, and as it was before. */
type FieldChange = { field: CollectionField; previous: CollectionField };

/** A changed field's values as they read before and after it changes. */
type StoredFieldValues = {
  id: string;
  environment: ItemEnvironment;
  draft: string;
  published: string | null;
};

function fieldConversions(change: FieldChange, rows: StoredFieldValues[]) {
  const { field, previous } = change;
  const conversions: FieldConversion[] = [];

  for (const row of rows) {
    const draft = conversion(storedValue(row.draft, field.id), field, previous);
    const published = conversion(
      storedValue(row.published, field.id),
      field,
      previous,
    );

    if (draft !== undefined || published !== undefined) {
      conversions.push({
        i: row.id,
        e: row.environment,
        ...(draft === undefined ? {} : { d: draft }),
        ...(published === undefined ? {} : { p: published }),
      });
    }
  }

  return conversions;
}

/**
 * The most characters of conversions one statement takes as a parameter,
 * well inside D1's 2 MB limit on a value even when every character takes
 * three bytes.
 */
const conversionParameterSize = 500_000;

/**
 * Splits `entries` into groups whose JSON stays within one parameter, so a
 * field with many large values converts in several statements of the same
 * batch.
 */
export function parameterChunks<Entry>(entries: Entry[]) {
  const chunks: Entry[][] = [];
  let chunk: Entry[] = [];
  let size = 0;

  for (const entry of entries) {
    const entrySize = JSON.stringify(entry).length + 1;

    if (chunk.length > 0 && size + entrySize > conversionParameterSize) {
      chunks.push(chunk);
      chunk = [];
      size = 0;
    }

    chunk.push(entry);
    size += entrySize;
  }

  return chunk.length > 0 ? [...chunks, chunk] : chunks;
}

/** How many examples of values that cannot be converted a preview shows. */
const lostExamples = 3;

/** A value that cannot be converted, as a short example. */
function exampleText(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);

  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}

/**
 * Made-up development items for a collection's fields, each at an address
 * free of `taken`.
 */
function sampleItems(
  fields: CollectionFields,
  taken: ReadonlySet<string>,
  count = sampleItemCount,
  generated?: ItemValues[],
) {
  const used = new Set(taken);

  return (generated ?? sampleItemValues(fields, count)).map((values) => {
    const slug = freeSlug(itemSlugBase(fields, values), used);

    used.add(slug);

    return { id: crypto.randomUUID(), slug, draft: JSON.stringify(values) };
  });
}

// The live items a copy is made from.
const copied = alias(collectionItems, 'copied');

const defaultPageSize = 25;
// Values a person reads as text, which a search looks through.
const searchableTypes = new Set([
  'text',
  'long-text',
  'formatted',
  'number',
  'date',
  'choice',
]);

/**
 * Whether `entry`, a row of `json_each` over an item's values, holds a value
 * of the field `field` describes as JSON. A value left from a removed field,
 * or one that no longer fits a field whose type changed, reads as empty, as
 * `readItemValues` reads it. Images, links and references are only told
 * apart from empty.
 */
function readsAs(field: SQL) {
  return sql`CASE json_extract(${field}, '$.type') WHEN 'text' THEN entry.type = 'text' AND length(entry.value) <= 500 WHEN 'long-text' THEN entry.type = 'text' AND length(entry.value) <= 10000 WHEN 'formatted' THEN entry.type = 'text' AND length(entry.value) <= ${sql.raw(String(maximumFormattedText))} WHEN 'number' THEN entry.type IN ('integer', 'real') WHEN 'boolean' THEN entry.type IN ('true', 'false') WHEN 'date' THEN entry.type = 'text' AND entry.value GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' WHEN 'choice' THEN entry.type = 'text' AND entry.value IN (SELECT value FROM json_each(${field}, '$.options')) WHEN 'image' THEN entry.type = 'text' WHEN 'reference' THEN entry.type = 'text' WHEN 'link' THEN entry.type = 'object' ELSE 0 END`;
}

/** A field's value of an item, empty when it does not read as the field. */
function fieldValue(values: Column, field: CollectionField) {
  return sql`(SELECT entry.value FROM json_each(${values}) AS entry WHERE entry.key = ${field.id} AND ${readsAs(sql`${JSON.stringify(field)}`)})`;
}

/**
 * The value a filter compares with, as the field's values are stored: a
 * number, `1` or `0` for yes or no, or text. `undefined` when it cannot be
 * one, so the filter is left out.
 */
function filterOperand(field: CollectionField, value: string) {
  if (field.type === 'number') {
    const number = Number(value);

    return value.trim() !== '' && Number.isFinite(number) ? number : undefined;
  }

  if (field.type === 'boolean') {
    if (value === 'true') {
      return 1;
    }

    return value === 'false' ? 0 : undefined;
  }

  return value;
}

/**
 * Whether an item meets a filter. Text compares ignoring case. Empty values
 * never match a comparison except "is not". A filter on a field the
 * collection no longer has, with a comparison its type does not take, or
 * still missing its value is left out, so a half-written one shows every
 * item.
 */
function filterMatches(
  values: Column,
  fields: CollectionFields,
  filter: ItemFilter,
): SQL | undefined {
  const field = fields.find((candidate) => candidate.id === filter.field);

  if (!field || !itemFilterOperators[field.type].includes(filter.operator)) {
    return undefined;
  }

  const value = fieldValue(values, field);

  if (filter.operator === 'empty') {
    return sql`(${value} IS NULL OR ${value} = '')`;
  }

  if (filter.operator === 'notEmpty') {
    return sql`(${value} IS NOT NULL AND ${value} <> '')`;
  }

  const operand =
    filterTakesValue(filter.operator) && filter.value !== undefined
      ? filterOperand(field, filter.value)
      : undefined;

  if (operand === undefined) {
    return undefined;
  }

  const text = field.type === 'text' || field.type === 'long-text';
  const compared = text ? sql`lower(${value})` : value;
  const against = text ? sql`lower(${operand})` : sql`${operand}`;

  switch (filter.operator) {
    case 'contains':
      return sql`instr(lower(${value}), lower(${operand})) > 0`;
    case 'is':
      return sql`${compared} = ${against}`;
    case 'isNot':
      return sql`(${value} IS NULL OR ${compared} <> ${against})`;
    case 'less':
      return sql`${value} < ${against}`;
    case 'greater':
      return sql`${value} > ${against}`;
    default:
      return undefined;
  }
}

/**
 * Whether an item's address or a readable value contains `search`, ignoring
 * case. `instr` reads wildcards as written and has no pattern length limit,
 * which D1 sets on `LIKE`.
 */
function matches(values: Column, fields: CollectionFields, search: string) {
  const searched = JSON.stringify(
    fields.filter((field) => searchableTypes.has(field.type)),
  );

  return sql`(instr(lower(${collectionItems.slug}), lower(${search})) > 0 OR EXISTS (SELECT 1 FROM json_each(${values}) AS entry JOIN json_each(${searched}) AS field ON entry.key = json_extract(field.value, '$.id') WHERE ${readsAs(sql`field.value`)} AND instr(lower(CAST(entry.value AS TEXT)), lower(${search})) > 0))`;
}

/**
 * What a list is sorted by: one of the item's own columns or a field's
 * value. Items without the value come last either way.
 */
function itemOrder(
  values: Column,
  fields: CollectionFields,
  sort: ItemSort | undefined,
  direction: 'asc' | 'desc' | undefined,
): SQL[] {
  const order = direction === 'desc' ? desc : asc;

  if (sort === 'slug') {
    return [order(collectionItems.slug)];
  }

  if (sort === 'createdAt') {
    return [order(collectionItems.createdAt)];
  }

  if (sort === 'updatedAt') {
    return [order(collectionItems.updatedAt)];
  }

  const field = fields.find((candidate) => candidate.id === sort);

  if (!field) {
    return [order(collectionItems.position)];
  }

  // Empty when the stored value no longer fits the field, as it reads.
  const value = fieldValue(values, field);

  return [sql`(${value} IS NULL)`, order(sql`${value} COLLATE NOCASE`)];
}

const makeCollections = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  // Collections belong to the project's Backend part while it is active.
  const scope = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    permission: ApplicationPermission,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      permission,
    );
    const [part] = yield* database.query(() =>
      db
        .select({ id: projectParts.id })
        .from(projectParts)
        .where(
          and(
            eq(projectParts.id, partId),
            eq(projectParts.applicationId, projectId),
            eq(projectParts.kind, 'backend'),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (!part) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      project,
      actor,
      authorized: sql`${hasProjectPermission(actor.id, projectId, permission)} AND ${activeBackendPart(projectId, partId)}`,
    };
  });

  // Whether a SQL condition holds for the project now, to explain a refused write.
  const holds = (projectId: string, condition: SQL) =>
    database
      .query(() =>
        db
          .select({ value: sql<number>`${condition}` })
          .from(applications)
          .where(eq(applications.id, projectId)),
      )
      .pipe(Effect.map(([row]) => Boolean(row?.value)));

  const findCollection = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    authorized: SQL,
  ) {
    const [record] = yield* database.query(() =>
      db
        .select()
        .from(projectCollections)
        .where(
          and(
            eq(projectCollections.id, collectionId),
            eq(projectCollections.applicationId, projectId),
            eq(projectCollections.partId, partId),
            isNull(projectCollections.deletedAt),
            authorized,
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return presentCollection(record);
  });

  const readCollections = (
    projectId: string,
    partId: string,
    authorized: SQL,
  ) =>
    database
      .query(() =>
        db
          .select()
          .from(projectCollections)
          .where(
            and(
              eq(projectCollections.applicationId, projectId),
              eq(projectCollections.partId, partId),
              isNull(projectCollections.deletedAt),
              authorized,
            ),
          )
          .orderBy(
            asc(projectCollections.createdAt),
            asc(projectCollections.id),
          ),
      )
      .pipe(Effect.map((records) => records.map(presentCollection)));

  const listCollections = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const { authorized } = yield* scope(projectId, partId, 'read');

    return yield* readCollections(projectId, partId, authorized);
  });

  /**
   * When one environment's items last changed, deletions included, and when
   * the latest of its items still published was published. Edits include
   * unpublished drafts, so live data takes `content`, as seeing drafts does.
   * Development data is never published, and takes `design`, as reading it
   * does.
   */
  const environmentActivity = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    environment: ItemEnvironment,
  ) {
    const { authorized } = yield* scope(
      projectId,
      partId,
      environment === 'development' ? 'design' : 'content',
    );
    const [activity] = yield* database.query(() =>
      db
        .select({
          edited: sql<
            number | null
          >`MAX(COALESCE(${collectionItems.deletedAt}, ${collectionItems.updatedAt}))`,
          published: sql<
            number | null
          >`MAX(CASE WHEN ${collectionItems.deletedAt} IS NULL THEN ${collectionItems.publishedAt} END)`,
        })
        .from(collectionItems)
        .innerJoin(
          projectCollections,
          eq(projectCollections.id, collectionItems.collectionId),
        )
        .where(
          and(
            eq(collectionItems.applicationId, projectId),
            eq(collectionItems.environment, environment),
            eq(projectCollections.applicationId, projectId),
            eq(projectCollections.partId, partId),
            isNull(projectCollections.deletedAt),
            authorized,
          ),
        ),
    );

    return {
      environment,
      lastEdited: activity?.edited ?? null,
      lastPublished: activity?.published ?? null,
    };
  });

  /**
   * The collections queries can name, with the condition that lets the
   * actor read their development data. Queries are designed, so reading
   * them needs `design`.
   */
  const queryableCollections = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const { authorized } = yield* scope(projectId, partId, 'design');
    const collections = yield* readCollections(projectId, partId, authorized);

    return { collections, authorized };
  });

  /**
   * The project's Backend, if it has one, with its collections for designing.
   * Sites and drafts read it several times a request, so it is one query.
   */
  const backendCollections = Effect.fnUntraced(function* (projectId: string) {
    const rows = yield* database.query(() =>
      db
        .select({ backendId: projectParts.id, collection: projectCollections })
        .from(projectParts)
        .leftJoin(
          projectCollections,
          and(
            eq(projectCollections.applicationId, projectParts.applicationId),
            eq(projectCollections.partId, projectParts.id),
            isNull(projectCollections.deletedAt),
          ),
        )
        .where(
          and(
            eq(projectParts.applicationId, projectId),
            eq(projectParts.kind, 'backend'),
            isNull(projectParts.archivedAt),
          ),
        )
        .orderBy(asc(projectCollections.createdAt), asc(projectCollections.id)),
    );
    const [first] = rows;

    if (!first) {
      return { backendId: null, collections: [] };
    }

    yield* applicationsService.requireApplication(projectId, 'design');

    return {
      backendId: first.backendId,
      collections: rows.flatMap(({ backendId, collection }) =>
        collection && backendId === first.backendId
          ? [presentCollection(collection)]
          : [],
      ),
    };
  });

  const getCollection = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
  ) {
    const { authorized } = yield* scope(projectId, partId, 'read');

    return yield* findCollection(projectId, partId, collectionId, authorized);
  });

  // A collection's address comes from its name until one is chosen.
  const collectionAddress = Effect.fnUntraced(function* (
    projectId: string,
    collectionId: string,
    name: string,
    chosen: unknown,
  ) {
    if (chosen !== undefined) {
      return yield* parseInput(collectionSlug, chosen);
    }

    const base = slugFromName(name);
    const taken = yield* database.query(() =>
      db
        .select({ slug: projectCollections.slug })
        .from(projectCollections)
        .where(
          and(
            eq(projectCollections.applicationId, projectId),
            ne(projectCollections.id, collectionId),
            isNull(projectCollections.deletedAt),
            slugsLike(sql`${projectCollections.slug}`, base),
          ),
        ),
    );

    return freeSlug(base, new Set(taken.map((row) => row.slug)));
  });

  const collectionSlugFree = (
    projectId: string,
    collectionId: string,
    slug: string,
  ) =>
    sql`NOT EXISTS (SELECT 1 FROM project_collections WHERE application_id = ${projectId} AND slug = ${slug} AND id <> ${collectionId} AND deleted_at IS NULL)`;

  const createCollection = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: CollectionInput,
  ) {
    const { project, actor, authorized } = yield* scope(
      projectId,
      partId,
      'design',
    );
    const id = crypto.randomUUID();
    const name = yield* parseInput(collectionName, input.name);
    const fields = yield* parseInput(collectionFields, input.fields);
    const slug = yield* collectionAddress(projectId, id, name, input.slug);
    const slugFree = collectionSlugFree(projectId, id, slug);
    const belowLimit = sql`(SELECT COUNT(*) FROM project_collections WHERE application_id = ${projectId} AND deleted_at IS NULL) < ${maximumCollections}`;
    // A new collection can point at itself, which is not stored yet.
    const targetsExist = collectionsExist(
      projectId,
      referencedCollections(id, fields),
    );
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${slugFree} AND ${belowLimit} AND ${targetsExist}`,
        [
          db
            .insert(projectCollections)
            .values({
              id,
              applicationId: projectId,
              partId,
              name,
              slug,
              fields: JSON.stringify(fields),
              // To the millisecond, so collections list in the order made.
              createdAt: new Date(),
            })
            .returning(),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'collection.created',
            executionId: execution.id,
          }),
          // Its development data starts with samples to design with.
          ...sampleItems(fields, new Set()).map((sample, position) =>
            db.insert(collectionItems).values({
              ...sample,
              collectionId: id,
              applicationId: projectId,
              environment: 'development',
              position,
            }),
          ),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (denied) =>
            Effect.gen(function* () {
              if (!(yield* holds(projectId, slugFree))) {
                return yield* Effect.fail(
                  new CollectionSlugTakenError(undefined),
                );
              }

              if (!(yield* holds(projectId, belowLimit))) {
                return yield* Effect.fail(
                  new CollectionLimitError({
                    limit: maximumCollections,
                    of: 'collections',
                  }),
                );
              }

              if (!(yield* holds(projectId, targetsExist))) {
                return yield* Effect.fail(
                  new FieldCollectionMissingError(undefined),
                );
              }

              return yield* Effect.fail(denied);
            }),
        ),
      );

    return presentCollection(records[0]!);
  });

  /**
   * Each item's stored values of `fieldIds`, as JSON objects, read without
   * the rest of its values.
   */
  const readFieldValues = (
    collectionId: string,
    fieldIds: string[],
    environment?: ItemEnvironment,
  ) => {
    const listed = JSON.stringify(fieldIds);

    return database.query(() =>
      db
        .select({
          id: collectionItems.id,
          environment: collectionItems.environment,
          revision: collectionItems.revision,
          publishedRevision: collectionItems.publishedRevision,
          draft: sql<string>`(SELECT json_group_object(listed.value, json(${collectionItems.draft} -> ('$."' || listed.value || '"'))) FROM json_each(${listed}) AS listed)`,
          published: sql<
            string | null
          >`CASE WHEN ${collectionItems.published} IS NULL THEN NULL ELSE (SELECT json_group_object(listed.value, json(${collectionItems.published} -> ('$."' || listed.value || '"'))) FROM json_each(${listed}) AS listed) END`,
        })
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.collectionId, collectionId),
            isNull(collectionItems.deletedAt),
            environment === undefined
              ? undefined
              : eq(collectionItems.environment, environment),
          ),
        ),
    );
  };

  /**
   * Converts the stored values of fields whose type changed, in both
   * environments. The writes hold only while no item changed since its
   * values were read, which `unchanged` checks in the batch.
   */
  const valueConversions = Effect.fnUntraced(function* (
    collectionId: string,
    changed: FieldChange[],
  ) {
    const rows = yield* readFieldValues(
      collectionId,
      changed.map((change) => change.field.id),
    );
    const seen = JSON.stringify(
      rows.map((row) => [
        row.id,
        row.environment,
        row.revision,
        row.publishedRevision,
      ]),
    );
    const unchanged = sql`(SELECT COUNT(*) FROM collection_items WHERE collection_id = ${collectionId} AND deleted_at IS NULL) = ${rows.length} AND NOT EXISTS (SELECT 1 FROM json_each(${seen}) AS seen WHERE NOT EXISTS (SELECT 1 FROM collection_items AS item WHERE item.id = seen.value ->> '$[0]' AND item.environment = seen.value ->> '$[1]' AND item.collection_id = ${collectionId} AND item.deleted_at IS NULL AND item.revision = seen.value ->> '$[2]' AND item.published_revision IS seen.value ->> '$[3]'))`;
    const updates = changed.flatMap((change) => {
      const path = valuePath(change.field.id);

      return parameterChunks(fieldConversions(change, rows)).map((chunk) =>
        db
          .update(collectionItems)
          .set({
            draft: sql`CASE WHEN json_type(conversion.value, '$.d') IS NULL THEN collection_items.draft WHEN json_type(conversion.value, '$.d') = 'null' THEN json_remove(collection_items.draft, ${path}) ELSE json_set(collection_items.draft, ${path}, conversion.value -> '$.d') END`,
            published: sql`CASE WHEN collection_items.published IS NULL OR json_type(conversion.value, '$.p') IS NULL THEN collection_items.published WHEN json_type(conversion.value, '$.p') = 'null' THEN json_remove(collection_items.published, ${path}) ELSE json_set(collection_items.published, ${path}, conversion.value -> '$.p') END`,
          })
          .from(sql`json_each(${JSON.stringify(chunk)}) AS conversion`)
          .where(
            sql`collection_items.id = conversion.value ->> '$.i' AND collection_items.environment = conversion.value ->> '$.e' AND collection_items.collection_id = ${collectionId}`,
          ),
      );
    });

    return { unchanged, updates };
  });

  /**
   * What saves a collection with another name, address or fields, and what
   * that depends on. Callers check who asks, and whether the address is free
   * and the collections that fields point at are there.
   */
  const collectionChange = Effect.fnUntraced(function* (
    current: SavedCollection,
    { name, slug, fields }: Pick<SavedCollection, 'name' | 'slug' | 'fields'>,
    now: Date,
  ) {
    const retired = yield* parseInput(
      retiredCollectionFields,
      retireFields(
        current.fields,
        current.retiredFields,
        fields,
        now.getTime(),
      ),
    );
    const changed = changedFields(knownFields(current), fields);
    const conversions =
      changed.length > 0
        ? yield* valueConversions(current.id, changed)
        : { unchanged: sql`1`, updates: [] };

    return {
      guard: sql`${conversions.unchanged} AND EXISTS (SELECT 1 FROM project_collections WHERE id = ${current.id} AND application_id = ${current.applicationId} AND revision = ${current.revision} AND deleted_at IS NULL)`,
      update: db
        .update(projectCollections)
        .set({
          name,
          slug,
          fields: JSON.stringify(fields),
          retiredFields: JSON.stringify(retired),
          revision: current.revision + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(projectCollections.id, current.id),
            eq(projectCollections.applicationId, current.applicationId),
          ),
        )
        .returning(),
      conversions: conversions.updates,
    };
  });

  /**
   * Renames a collection or changes its address or fields. A field left out
   * is retired: items keep its values, and a save lists it again to restore
   * it. Values of a field whose type changed are converted, and ones that
   * cannot be become empty, as `previewFields` shows first.
   */
  const saveCollection = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    expectedRevision: number,
    input: CollectionInput,
  ) {
    const { project, actor, authorized } = yield* scope(
      projectId,
      partId,
      'design',
    );
    const current = yield* findCollection(
      projectId,
      partId,
      collectionId,
      authorized,
    );
    const name = yield* parseInput(collectionName, input.name);
    const fields = yield* parseInput(collectionFields, input.fields);
    const slug =
      input.slug === undefined
        ? current.slug
        : yield* parseInput(collectionSlug, input.slug);
    const slugFree = collectionSlugFree(projectId, collectionId, slug);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new CollectionConflictError(undefined));
    }

    const targetsExist = collectionsExist(
      projectId,
      referencedCollections(collectionId, fields),
    );
    const change = yield* collectionChange(
      current,
      { name, slug, fields },
      new Date(),
    );
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${slugFree} AND ${targetsExist} AND ${change.guard}`,
        [
          change.update,
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'collection.saved',
            executionId: execution.id,
          }),
          ...change.conversions,
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            Effect.gen(function* () {
              if (!(yield* holds(projectId, slugFree))) {
                return yield* Effect.fail(
                  new CollectionSlugTakenError(undefined),
                );
              }

              if (!(yield* holds(projectId, targetsExist))) {
                return yield* Effect.fail(
                  new FieldCollectionMissingError(undefined),
                );
              }

              return yield* Effect.fail(new CollectionConflictError(undefined));
            }),
        ),
      );

    return presentCollection(records[0]!);
  });

  /**
   * What saving `fields` does to the collection's live items: which values of
   * each changed field cannot be converted and become empty, with examples,
   * and which items lack a value for each newly required field. Callers check
   * who asks.
   */
  const fieldEffects = Effect.fnUntraced(function* (
    current: SavedCollection,
    fields: CollectionFields,
  ) {
    const before = knownFields(current);
    const changed = changedFields(before, fields);
    const required = newlyRequiredFields(current.fields, fields);
    const fieldIds = [
      ...new Set([
        ...changed.map((change) => change.field.id),
        ...required.map((field) => field.id),
      ]),
    ];
    const rows =
      fieldIds.length > 0
        ? yield* readFieldValues(current.id, fieldIds, 'live')
        : [];

    return {
      changes: changed.map(({ field, previous }) => {
        // An item has a value as edited and one as published. It counts once.
        const items = rows
          .map(({ id, draft, published }) => ({
            id,
            values: [draft, published].flatMap((stored) => {
              const value = storedValue(stored, field.id);

              return value === undefined ? [] : [value];
            }),
          }))
          .filter(({ values }) => values.length > 0);
        const lost = items
          .map(({ id, values }) => ({
            id,
            values: values.filter(
              (value) => convertItemValue(value, field, previous) === undefined,
            ),
          }))
          .filter(({ values }) => values.length > 0);

        return {
          fieldId: field.id,
          name: field.name,
          values: items.length,
          lostIds: lost.map(({ id }) => id),
          examples: [
            ...new Set(lost.flatMap((item) => item.values).map(exampleText)),
          ].slice(0, lostExamples),
        };
      }),
      required: required.map((field) => ({
        fieldId: field.id,
        name: field.name,
        itemIds: rows.flatMap((row) => {
          const value = convertItemValue(
            storedValue(row.draft, field.id),
            field,
            before.find((candidate) => candidate.id === field.id) ?? field,
          );

          return value === undefined || value === '' ? [row.id] : [];
        }),
      })),
    };
  });

  /** What saving `fields` would do to the collection's live items. */
  const previewFields = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    input: { fields: unknown },
  ) {
    const { authorized } = yield* scope(projectId, partId, 'design');
    const current = yield* findCollection(
      projectId,
      partId,
      collectionId,
      authorized,
    );
    const { changes, required } = yield* fieldEffects(
      current,
      yield* parseInput(collectionFields, input.fields),
    );

    return {
      changes: changes.map(({ lostIds, ...change }) => ({
        ...change,
        lost: lostIds.length,
      })),
      required: required.map(({ itemIds, ...field }) => ({
        ...field,
        missing: itemIds.length,
      })),
    };
  });

  /**
   * Erases a removed field's values from every item, deleted ones too, for
   * data that must go. Older releases then read the field as empty.
   */
  const eraseField = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    fieldId: string,
    expectedRevision: number,
  ) {
    const { project, actor, authorized } = yield* scope(
      projectId,
      partId,
      'design',
    );
    const current = yield* findCollection(
      projectId,
      partId,
      collectionId,
      authorized,
    );
    const erasing = current.retiredFields.some(
      (entry) => entry.field.id === fieldId && entry.erasedAt === null,
    );

    if (current.revision !== expectedRevision || !erasing) {
      return yield* Effect.fail(new CollectionConflictError(undefined));
    }

    const erasedAt = Date.now();
    const retired: RetiredCollectionFields = current.retiredFields.map(
      (entry) => (entry.field.id === fieldId ? { ...entry, erasedAt } : entry),
    );
    const path = valuePath(fieldId);
    const [, records] = yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_collections WHERE id = ${collectionId} AND application_id = ${projectId} AND revision = ${expectedRevision} AND deleted_at IS NULL)`,
      [
        db
          .update(projectCollections)
          .set({
            retiredFields: JSON.stringify(retired),
            revision: expectedRevision + 1,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(projectCollections.id, collectionId),
              eq(projectCollections.applicationId, projectId),
            ),
          )
          .returning(),
        db
          .update(collectionItems)
          .set({
            draft: sql`json_remove(${collectionItems.draft}, ${path})`,
            published: sql`json_remove(${collectionItems.published}, ${path})`,
          })
          .where(
            and(
              eq(collectionItems.collectionId, collectionId),
              eq(collectionItems.applicationId, projectId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'collection.field_erased',
          executionId: execution.id,
        }),
      ],
    );

    return presentCollection(records[0]!);
  });

  // Deleting a collection hides it and its items; nothing is erased.
  const deleteCollection = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    expectedRevision: number,
  ) {
    const { project, actor, authorized } = yield* scope(
      projectId,
      partId,
      'design',
    );
    const current = yield* findCollection(
      projectId,
      partId,
      collectionId,
      authorized,
    );

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new CollectionConflictError(undefined));
    }

    // Reference fields of other collections would point at nothing.
    const unreferenced = sql`NOT EXISTS (${referencesTo(projectId, collectionId)})`;

    yield* database
      .commit(
        sql`${authorized} AND ${unreferenced} AND EXISTS (SELECT 1 FROM project_collections WHERE id = ${collectionId} AND application_id = ${projectId} AND revision = ${expectedRevision} AND deleted_at IS NULL)`,
        [
          db
            .update(projectCollections)
            .set({ deletedAt: new Date() })
            .where(
              and(
                eq(projectCollections.id, collectionId),
                eq(projectCollections.applicationId, projectId),
              ),
            ),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'collection.deleted',
            executionId: execution.id,
          }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            Effect.gen(function* () {
              const referencing = yield* database.query(() =>
                db.all<{ name: string }>(referencesTo(projectId, collectionId)),
              );

              if (referencing.length > 0) {
                return yield* Effect.fail(
                  new CollectionInUseError({
                    collections: referencing.map((row) => row.name),
                  }),
                );
              }

              return yield* Effect.fail(new CollectionConflictError(undefined));
            }),
        ),
      );
  });

  /**
   * Items of a collection that is not deleted, in one environment. Live data
   * needs `permission`. Development data is for designing, so it needs
   * `design` whatever is done with it.
   */
  const itemScope = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    permission: ApplicationPermission,
  ) {
    const context = yield* scope(
      projectId,
      partId,
      environment === 'development' ? 'design' : permission,
    );
    const collection = yield* findCollection(
      projectId,
      partId,
      collectionId,
      context.authorized,
    );

    return {
      ...context,
      collection,
      authorized: sql`${context.authorized} AND ${activeCollection(projectId, partId, collectionId)}`,
    };
  });

  /**
   * People who edit items see drafts. Viewers see only published items, and
   * only their published values.
   */
  const presentItem = (
    fields: CollectionFields,
    record: typeof collectionItems.$inferSelect,
    withDrafts: boolean,
  ) => ({
    id: record.id,
    collectionId: record.collectionId,
    environment: record.environment,
    slug: record.slug,
    position: record.position,
    revision: record.revision,
    draft: withDrafts ? readItemValues(fields, JSON.parse(record.draft)) : null,
    published:
      record.published === null
        ? null
        : readItemValues(fields, JSON.parse(record.published)),
    publishedRevision: record.publishedRevision,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });

  const findItem = Effect.fnUntraced(function* (
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
    authorized: SQL,
  ) {
    const [record] = yield* database.query(() =>
      db
        .select()
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.id, itemId),
            eq(collectionItems.collectionId, collectionId),
            eq(collectionItems.environment, environment),
            isNull(collectionItems.deletedAt),
            authorized,
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return record;
  });

  // Whether the actor edits items, which decides whether they see drafts.
  const editsItems = (projectId: string) =>
    Effect.exit(
      applicationsService.requireApplication(projectId, 'content'),
    ).pipe(Effect.map(Exit.isSuccess));

  const listItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    query: ItemQuery = {},
  ) {
    const { actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'read',
    );
    const withDrafts = yield* editsItems(projectId);
    // Checked in the query too, so a role lowered meanwhile hides drafts.
    const visible = withDrafts
      ? hasProjectPermission(actor.id, projectId, 'content')
      : sql`${collectionItems.published} IS NOT NULL`;
    // Editors search and sort by drafts, viewers by what is published.
    const values = withDrafts
      ? collectionItems.draft
      : collectionItems.published;
    const search = query.search?.trim();
    const where = and(
      eq(collectionItems.collectionId, collectionId),
      eq(collectionItems.applicationId, projectId),
      eq(collectionItems.environment, environment),
      isNull(collectionItems.deletedAt),
      search ? matches(values, collection.fields, search) : undefined,
      ...(query.filters ?? []).map((filter) =>
        filterMatches(values, collection.fields, filter),
      ),
      visible,
      authorized,
    );
    const pageSize = query.pageSize ?? defaultPageSize;
    const page = query.page ?? 1;
    const records = yield* database.query(() =>
      db
        .select()
        .from(collectionItems)
        .where(where)
        .orderBy(
          ...itemOrder(values, collection.fields, query.sort, query.direction),
          asc(collectionItems.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    );
    const [counted] = yield* database.query(() =>
      db
        .select({ total: sql<number>`COUNT(*)` })
        .from(collectionItems)
        .where(where),
    );

    const items = records.map((record) =>
      presentItem(collection.fields, record, withDrafts),
    );

    return {
      items,
      total: counted?.total ?? 0,
      // Titles of the items reference fields point at, for the table.
      referenced: yield* referencedTitles(
        projectId,
        environment,
        collection.fields,
        items,
        values,
        visible,
      ),
    };
  });

  /**
   * The titles of the items that reference fields of `items` point at, by
   * ID, read from `values`, drafts or published values, for whoever
   * `visible` lets read them, as the listed items were. An item that is gone,
   * or not visible, has none. An item with no title reads as its address.
   * Only each title is read, never the rest of an item's values.
   */
  const referencedTitles = Effect.fnUntraced(function* (
    projectId: string,
    environment: ItemEnvironment,
    fields: CollectionFields,
    items: { draft: ItemValues | null; published: ItemValues | null }[],
    values: Column,
    visible: SQL,
  ) {
    const targets = items.flatMap((item) =>
      [item.draft, item.published].flatMap((stored) =>
        stored === null ? [] : itemReferences(fields, stored).items,
      ),
    );

    if (targets.length === 0) {
      return {};
    }

    const listed = JSON.stringify(targets);
    // The target collection's first text field, as `itemTitle` reads it.
    const path = sql`('$."' || (field.value ->> '$.id') || '"')`;
    const title = sql<
      string | null
    >`(SELECT CASE WHEN json_type(${values}, ${path}) = 'text' AND length(${values} ->> ${path}) <= 500 THEN ${values} ->> ${path} END FROM json_each(${projectCollections.fields}) AS field WHERE field.value ->> '$.type' = 'text' ORDER BY field.key LIMIT 1)`;
    const rows = yield* database.query(() =>
      db
        .select({ id: collectionItems.id, slug: collectionItems.slug, title })
        .from(collectionItems)
        .innerJoin(
          projectCollections,
          eq(projectCollections.id, collectionItems.collectionId),
        )
        .where(
          and(
            sql`EXISTS (SELECT 1 FROM json_each(${listed}) AS target WHERE target.value ->> '$.itemId' = ${collectionItems.id} AND target.value ->> '$.collectionId' = ${collectionItems.collectionId})`,
            eq(collectionItems.applicationId, projectId),
            eq(collectionItems.environment, environment),
            isNull(collectionItems.deletedAt),
            eq(projectCollections.applicationId, projectId),
            isNull(projectCollections.deletedAt),
            visible,
          ),
        ),
    );
    const titles: Record<string, string> = {};

    for (const row of rows) {
      titles[row.id] = row.title || row.slug;
    }

    return titles;
  });

  const getItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
  ) {
    const { actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'read',
    );
    const withDrafts = yield* editsItems(projectId);
    const visible = withDrafts
      ? hasProjectPermission(actor.id, projectId, 'content')
      : sql`${collectionItems.published} IS NOT NULL`;
    const record = yield* findItem(
      collectionId,
      environment,
      itemId,
      sql`${visible} AND ${authorized}`,
    );

    return presentItem(collection.fields, record, withDrafts);
  });

  // Checks values against the collection's fields and the project's library.
  const checkValues = Effect.fnUntraced(function* (
    projectId: string,
    environment: ItemEnvironment,
    fields: CollectionFields,
    input: unknown,
  ) {
    const values: ItemValues = yield* parseInput(itemValues(fields), input);

    if (JSON.stringify(values).length > maximumItemValuesSize) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const referencesValid = referencesExist(
      projectId,
      environment,
      itemReferences(fields, values),
    );

    if (!(yield* holds(projectId, referencesValid))) {
      return yield* Effect.fail(new ItemReferenceMissingError(undefined));
    }

    return { values, referencesValid };
  });

  // An item's address comes from its title until it is published or chosen.
  const itemAddress = Effect.fnUntraced(function* (
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
    base: string,
    chosen: unknown,
  ) {
    if (chosen !== undefined) {
      return yield* parseInput(collectionSlug, chosen);
    }

    const taken = yield* database.query(() =>
      db
        .select({ slug: collectionItems.slug })
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.collectionId, collectionId),
            eq(collectionItems.environment, environment),
            ne(collectionItems.id, itemId),
            isNull(collectionItems.deletedAt),
            slugsLike(sql`${collectionItems.slug}`, base),
          ),
        ),
    );

    return freeSlug(base, new Set(taken.map((row) => row.slug)));
  });

  const itemSlugFree = (
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
    slug: string,
  ) =>
    sql`NOT EXISTS (SELECT 1 FROM collection_items WHERE collection_id = ${collectionId} AND environment = ${environment} AND slug = ${slug} AND id <> ${itemId} AND deleted_at IS NULL)`;

  // Room for `count` more items in the collection's data in one environment.
  const roomFor = (
    collectionId: string,
    environment: ItemEnvironment,
    count: number,
  ) =>
    sql`(SELECT COUNT(*) FROM collection_items WHERE collection_id = ${collectionId} AND environment = ${environment} AND deleted_at IS NULL) <= ${maximumCollectionItems - count}`;

  // After the last item of the collection's data in one environment.
  const nextPosition = (collectionId: string, environment: ItemEnvironment) =>
    sql`(SELECT COALESCE(MAX(position), -1) + 1 FROM collection_items WHERE collection_id = ${collectionId} AND environment = ${environment})`;

  // The fields an item was checked against are still the collection's.
  const fieldsUnchanged = (collectionId: string, revision: number) =>
    sql`EXISTS (SELECT 1 FROM project_collections WHERE id = ${collectionId} AND revision = ${revision})`;

  // Explains a refused item write from the conditions it was guarded by.
  const refusedItemWrite = (
    projectId: string,
    collectionId: string,
    collectionRevision: number,
    checks: { slugFree?: SQL; referencesValid?: SQL; belowLimit?: SQL },
  ) =>
    Effect.gen(function* () {
      if (checks.slugFree && !(yield* holds(projectId, checks.slugFree))) {
        return yield* Effect.fail(new ItemSlugTakenError(undefined));
      }

      if (
        checks.referencesValid &&
        !(yield* holds(projectId, checks.referencesValid))
      ) {
        return yield* Effect.fail(new ItemReferenceMissingError(undefined));
      }

      if (checks.belowLimit && !(yield* holds(projectId, checks.belowLimit))) {
        return yield* Effect.fail(
          new CollectionLimitError({
            limit: maximumCollectionItems,
            of: 'items',
          }),
        );
      }

      if (
        !(yield* holds(
          projectId,
          fieldsUnchanged(collectionId, collectionRevision),
        ))
      ) {
        return yield* Effect.fail(new CollectionConflictError(undefined));
      }

      return yield* Effect.fail(new RevisionConflictError(undefined));
    });

  const audit = (
    actorId: string,
    workspaceId: string,
    projectId: string,
    operation: string,
  ) =>
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId,
      workspaceId,
      applicationId: projectId,
      operation,
      executionId: execution.id,
    });

  const createItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    { today, ...input }: ItemInput & { today?: string | undefined },
  ) {
    const { project, actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'content',
    );
    const id = crypto.randomUUID();
    const { values: written, referencesValid } = yield* checkValues(
      projectId,
      environment,
      collection.fields,
      input.values,
    );
    const values = autofilledValues(
      collection.fields,
      written,
      'created',
      dateOfToday(today),
    );

    // The dates filled in count too.
    if (JSON.stringify(values).length > maximumItemValuesSize) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const slug = yield* itemAddress(
      collectionId,
      environment,
      id,
      itemSlugBase(collection.fields, values),
      input.slug,
    );
    const slugFree = itemSlugFree(collectionId, environment, id, slug);
    const belowLimit = roomFor(collectionId, environment, 1);
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${slugFree} AND ${referencesValid} AND ${belowLimit} AND ${fieldsUnchanged(collectionId, collection.revision)}`,
        [
          db
            .insert(collectionItems)
            .values({
              id,
              collectionId,
              applicationId: projectId,
              environment,
              slug,
              // New items go last.
              position: nextPosition(collectionId, environment),
              draft: JSON.stringify(values),
            })
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'item.created'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            refusedItemWrite(projectId, collectionId, collection.revision, {
              slugFree,
              referencesValid,
              belowLimit,
            }),
        ),
      );

    return presentItem(collection.fields, records[0]!, true);
  });

  const saveItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
    expectedRevision: number,
    input: ItemInput,
  ) {
    const { project, actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'content',
    );
    const current = yield* findItem(
      collectionId,
      environment,
      itemId,
      authorized,
    );
    const { values, referencesValid } = yield* checkValues(
      projectId,
      environment,
      collection.fields,
      input.values,
    );
    // A published item keeps its address, so links to it keep working.
    const slug =
      input.slug === undefined && current.publishedRevision !== null
        ? current.slug
        : yield* itemAddress(
            collectionId,
            environment,
            itemId,
            itemSlugBase(collection.fields, values),
            input.slug,
          );
    const slugFree = itemSlugFree(collectionId, environment, itemId, slug);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    // Removed fields keep their values, so older releases still read them.
    const draft = JSON.stringify({
      ...retiredValues(collection.retiredFields, JSON.parse(current.draft)),
      ...values,
    });

    if (draft.length > maximumItemValuesSize) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${slugFree} AND ${referencesValid} AND ${fieldsUnchanged(collectionId, collection.revision)} AND ${itemExists(collectionId, environment, itemId, expectedRevision)}`,
        [
          db
            .update(collectionItems)
            .set({
              slug,
              draft,
              revision: expectedRevision + 1,
              updatedAt: new Date(),
            })
            .where(itemMatches(collectionId, environment, itemId))
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'item.saved'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            refusedItemWrite(projectId, collectionId, collection.revision, {
              slugFree,
              referencesValid,
            }),
        ),
      );

    return presentItem(collection.fields, records[0]!, true);
  });

  /**
   * Publishes a live item's current draft. Publishing keeps the revision, so
   * an item whose published revision is its revision has no unpublished
   * changes. Dates that fill in when published are written to the draft too,
   * which is a new revision. Development items are never published: no site
   * shows them.
   */
  const publishItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    itemId: string,
    expectedRevision: number,
    today?: string,
  ) {
    const { project, actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      'live',
      'content',
    );
    const current = yield* findItem(collectionId, 'live', itemId, authorized);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const stored = JSON.parse(current.draft);
    const written = readItemValues(collection.fields, stored);
    // Only a first publish fills dates in: on a published item, an empty date
    // is one that someone cleared.
    const values =
      current.published === null
        ? autofilledValues(
            collection.fields,
            written,
            'published',
            dateOfToday(today),
          )
        : written;
    const filled = values !== written;
    const revision = filled ? expectedRevision + 1 : expectedRevision;
    const draft = filled
      ? JSON.stringify({
          ...retiredValues(collection.retiredFields, stored),
          ...values,
        })
      : current.draft;
    const missing = missingRequiredFields(collection.fields, values);

    if (missing.length > 0) {
      return yield* Effect.fail(new ItemIncompleteError({ fields: missing }));
    }

    // Removed fields keep the values last published, so older releases
    // still read them.
    const published = JSON.stringify({
      ...retiredValues(
        collection.retiredFields,
        JSON.parse(current.published ?? 'null'),
      ),
      ...values,
    });

    if (Math.max(published.length, draft.length) > maximumItemValuesSize) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const referencesValid = referencesExist(
      projectId,
      'live',
      itemReferences(collection.fields, values),
    );
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${referencesValid} AND ${fieldsUnchanged(collectionId, collection.revision)} AND ${itemExists(collectionId, 'live', itemId, expectedRevision)}`,
        [
          db
            .update(collectionItems)
            .set({
              draft,
              published,
              revision,
              publishedRevision: revision,
              publishedAt: sql`(unixepoch() * 1000)`,
              updatedAt: new Date(),
            })
            .where(itemMatches(collectionId, 'live', itemId))
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'item.published'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            refusedItemWrite(projectId, collectionId, collection.revision, {
              referencesValid,
            }),
        ),
      );

    return presentItem(collection.fields, records[0]!, true);
  });

  // Takes a live item off the sites that show it; its draft stays.
  const unpublishItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    itemId: string,
  ) {
    const { project, actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      'live',
      'content',
    );
    yield* findItem(collectionId, 'live', itemId, authorized);
    const [, records] = yield* database.commit(
      sql`${authorized} AND ${itemExists(collectionId, 'live', itemId)}`,
      [
        db
          .update(collectionItems)
          .set({
            published: null,
            publishedRevision: null,
            publishedAt: null,
            updatedAt: new Date(),
          })
          .where(itemMatches(collectionId, 'live', itemId))
          .returning(),
        audit(actor.id, project.workspaceId, projectId, 'item.unpublished'),
      ],
    );

    return presentItem(collection.fields, records[0]!, true);
  });

  // Deleting an item hides it, published or not; nothing is erased.
  const deleteItem = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    itemId: string,
    expectedRevision: number,
  ) {
    const { project, actor, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'content',
    );
    const current = yield* findItem(
      collectionId,
      environment,
      itemId,
      authorized,
    );

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    yield* database
      .commit(
        sql`${authorized} AND ${itemExists(collectionId, environment, itemId, expectedRevision)}`,
        [
          db
            .update(collectionItems)
            .set({ deletedAt: new Date() })
            .where(itemMatches(collectionId, environment, itemId)),
          audit(actor.id, project.workspaceId, projectId, 'item.deleted'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new RevisionConflictError(undefined)),
        ),
      );
  });

  /**
   * Deletes several items at once. Every one must still be there, so a list
   * that is out of date deletes nothing.
   */
  const deleteItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    itemIds: readonly string[],
  ) {
    const { project, actor, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'content',
    );
    const listed = JSON.stringify(itemIds);
    const present = sql`(SELECT COUNT(DISTINCT value) FROM json_each(${listed})) = ${itemIds.length} AND NOT EXISTS (SELECT 1 FROM json_each(${listed}) listed WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = listed.value AND collection_id = ${collectionId} AND environment = ${environment} AND deleted_at IS NULL))`;

    yield* database
      .commit(sql`${authorized} AND ${present}`, [
        db
          .update(collectionItems)
          .set({ deletedAt: new Date() })
          .where(
            and(
              eq(collectionItems.collectionId, collectionId),
              eq(collectionItems.environment, environment),
              isNull(collectionItems.deletedAt),
              sql`${collectionItems.id} IN (SELECT value FROM json_each(${listed}))`,
            ),
          ),
        audit(actor.id, project.workspaceId, projectId, 'items.deleted'),
      ])
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new CollectionConflictError(undefined)),
        ),
      );
  });

  /**
   * Puts the collection's items in this order. The list must hold every
   * item exactly once, so an item added or deleted meanwhile refuses it.
   */
  const reorderItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    environment: ItemEnvironment,
    itemIds: readonly string[],
  ) {
    const { project, actor, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      environment,
      'content',
    );
    const order = JSON.stringify(itemIds);
    const complete = sql`(SELECT COUNT(DISTINCT value) FROM json_each(${order})) = ${itemIds.length} AND (SELECT COUNT(*) FROM collection_items WHERE collection_id = ${collectionId} AND environment = ${environment} AND deleted_at IS NULL) = ${itemIds.length} AND NOT EXISTS (SELECT 1 FROM json_each(${order}) listed WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = listed.value AND collection_id = ${collectionId} AND environment = ${environment} AND deleted_at IS NULL))`;

    yield* database
      .commit(sql`${authorized} AND ${complete}`, [
        db
          .update(collectionItems)
          .set({
            position: sql`(SELECT key FROM json_each(${order}) WHERE value = ${collectionItems.id})`,
          })
          .where(
            and(
              eq(collectionItems.collectionId, collectionId),
              eq(collectionItems.environment, environment),
              isNull(collectionItems.deletedAt),
            ),
          ),
        audit(actor.id, project.workspaceId, projectId, 'items.reordered'),
      ])
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new CollectionConflictError(undefined)),
        ),
      );
  });

  /**
   * Adds made-up items to the collection's development data, after any it
   * has, so there is something to design with.
   */
  const addSampleItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
    count = sampleItemCount,
    generation: { source?: 'basic' | 'ai'; prompt?: string } = {},
    job?: {
      id: string;
      offset: number;
      total: number;
      revision: number;
      index?: number;
    },
  ) {
    const amount = yield* parseInput(sampleItemAmount, count);
    const options = yield* parseInput(sampleGeneration, generation);
    const { project, actor, collection, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      'development',
      'design',
    );
    const taken = yield* database.query(() =>
      db
        .select({ slug: collectionItems.slug })
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.collectionId, collectionId),
            eq(collectionItems.environment, 'development'),
            isNull(collectionItems.deletedAt),
          ),
        ),
    );

    if (taken.length + amount > maximumCollectionItems) {
      return yield* Effect.fail(
        new CollectionLimitError({
          of: 'items',
          limit: maximumCollectionItems,
        }),
      );
    }

    let generated: ItemValues[] | undefined;

    if (options.source === 'ai') {
      if (
        !collection.fields.some(
          (field) => !['image', 'reference', 'link'].includes(field.type),
        )
      ) {
        return yield* Effect.fail(
          new SampleGenerationError({ reason: 'response' }),
        );
      }

      const config = yield* Config;

      if (!config.OPENROUTER_API_KEY) {
        return yield* Effect.fail(
          new SampleGenerationError({ reason: 'configuration' }),
        );
      }

      generated = yield* Effect.tryPromise({
        try: async () => {
          if (job) {
            const [intent] = await db
              .select({ command: backgroundJobs.command })
              .from(backgroundJobs)
              .where(eq(backgroundJobs.id, job.id));

            if (intent && intent.command !== 'active') {
              throw new SampleJobControl(intent.command);
            }
          }

          await reserveSampleRequest(
            db,
            config.OPENROUTER_API_KEY!,
            undefined,
            undefined,
            job?.id,
          );

          try {
            return await generateSampleValues({
              apiKey: config.OPENROUTER_API_KEY!,
              fields: collection.fields,
              count: amount,
              name: collection.name,
              prompt: options.prompt,
              executionId: execution.id,
            });
          } catch (error) {
            if (error instanceof SampleRateLimit) {
              await blockSampleRequests(db, error);
            }

            throw error;
          }
        },
        catch: (cause) =>
          new SampleGenerationError(
            { reason: 'response' },
            cause instanceof SampleRateLimit ||
              cause instanceof SampleJobControl
              ? { cause }
              : undefined,
          ),
      });
    }

    const samples = sampleItems(
      collection.fields,
      new Set(taken.map((row) => row.slug)),
      amount,
      generated,
    );

    if (job?.index !== undefined) {
      samples[0]!.slug = `sample-${job.id}-${job.index}`;
    }

    // Bind the requested slugs once, keeping even 100 samples below D1's
    // per-statement parameter limit while preserving the atomic guard.
    const slugs = JSON.stringify(samples.map((sample) => sample.slug));
    const slugsFree = sql`NOT EXISTS (SELECT 1 FROM collection_items WHERE collection_id = ${collectionId} AND environment = 'development' AND deleted_at IS NULL AND slug IN (SELECT value FROM json_each(${slugs})))`;
    const belowLimit = roomFor(collectionId, 'development', amount);

    yield* database
      .commit(
        sql`${authorized} AND ${slugsFree} AND ${belowLimit} AND ${fieldsUnchanged(collectionId, collection.revision)} ${job ? sql`AND ${fieldsUnchanged(collectionId, job.revision)} AND EXISTS (SELECT 1 FROM background_jobs WHERE id = ${job.id} AND actor_id = ${actor.id} AND project_id = ${projectId} AND collection_id = ${collectionId} AND ${job.index === undefined ? sql`completed = ${job.offset}` : sql`EXISTS (SELECT 1 FROM background_job_items i WHERE i.job_id = ${job.id} AND i.position = ${job.index} AND i.status = 'running')`} AND command <> 'stopped' AND status IN ('queued', 'running'))` : sql``}`,
        [
          audit(actor.id, project.workspaceId, projectId, 'items.sampled'),
          ...samples.map((sample) =>
            db.insert(collectionItems).values({
              ...sample,
              collectionId,
              applicationId: projectId,
              environment: 'development',
              position: nextPosition(collectionId, 'development'),
            }),
          ),
          ...(job?.index !== undefined
            ? [
                db
                  .update(backgroundJobItems)
                  .set({ status: 'completed' })
                  .where(
                    sql`${backgroundJobItems.jobId} = ${job.id} AND ${backgroundJobItems.position} = ${job.index}`,
                  ),
              ]
            : []),
          ...(job
            ? [
                db
                  .update(backgroundJobs)
                  .set({
                    completed:
                      job.index === undefined
                        ? job.offset + amount
                        : sql`${backgroundJobs.completed} + 1`,
                    status:
                      job.index === undefined
                        ? job.offset + amount === job.total
                          ? 'completed'
                          : 'running'
                        : sql`CASE WHEN ${backgroundJobs.completed} + 1 = ${job.total} THEN 'completed' ELSE 'running' END`,
                    updatedAt: Date.now(),
                  })
                  .where(eq(backgroundJobs.id, job.id)),
              ]
            : []),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () =>
            refusedItemWrite(projectId, collectionId, collection.revision, {
              slugFree: slugsFree,
              belowLimit,
            }),
        ),
      );
  });

  /**
   * Replaces the collection's development data with copies of its live
   * items, drafts and all, so designs can be tried on real content. A copy
   * keeps its live item's ID, so references between items still hold, and
   * a copy made before is brought back with a new revision. Live data is
   * never written.
   */
  const copyLiveItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collectionId: string,
  ) {
    const { project, actor, authorized } = yield* itemScope(
      projectId,
      partId,
      collectionId,
      'development',
      'design',
    );

    yield* database.commit(authorized, [
      db
        .update(collectionItems)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(collectionItems.collectionId, collectionId),
            eq(collectionItems.environment, 'development'),
            isNull(collectionItems.deletedAt),
          ),
        ),
      db
        .insert(collectionItems)
        .select((query) =>
          query
            .select({
              id: copied.id,
              collectionId: copied.collectionId,
              applicationId: copied.applicationId,
              environment: sql<ItemEnvironment>`'development'`.as(
                'environment',
              ),
              slug: copied.slug,
              position: copied.position,
              draft: copied.draft,
              published: sql<null>`NULL`.as('published'),
              publishedRevision: sql<null>`NULL`.as('published_revision'),
              publishedAt: sql<null>`NULL`.as('published_at'),
              revision: sql<number>`1`.as('revision'),
              deletedAt: sql<null>`NULL`.as('deleted_at'),
              createdAt: sql<number>`(unixepoch() * 1000)`.as('created_at'),
              updatedAt: sql<number>`(unixepoch() * 1000)`.as('updated_at'),
            })
            .from(copied)
            .where(
              and(
                eq(copied.collectionId, collectionId),
                eq(copied.applicationId, projectId),
                eq(copied.environment, 'live'),
                isNull(copied.deletedAt),
              ),
            ),
        )
        .onConflictDoUpdate({
          target: [collectionItems.id, collectionItems.environment],
          set: {
            slug: sql`excluded.slug`,
            position: sql`excluded.position`,
            draft: sql`excluded.draft`,
            published: null,
            publishedRevision: null,
            publishedAt: null,
            revision: sql`${collectionItems.revision} + 1`,
            deletedAt: null,
            updatedAt: sql`excluded.updated_at`,
          },
        }),
      audit(actor.id, project.workspaceId, projectId, 'items.copied'),
    ]);
  });

  return {
    listCollections,
    environmentActivity,
    queryableCollections,
    backendCollections,
    getCollection,
    createCollection,
    saveCollection,
    collectionChange,
    fieldEffects,
    previewFields,
    eraseField,
    deleteCollection,
    listItems,
    getItem,
    createItem,
    saveItem,
    publishItem,
    unpublishItem,
    deleteItem,
    deleteItems,
    reorderItems,
    addSampleItems,
    copyLiveItems,
  };
});

export class Collections extends Context.Service<Collections>()(
  '@texivora/backend/Collections',
  { make: makeCollections },
) {
  static layer = Layer.effect(Collections, Collections.make);
}
