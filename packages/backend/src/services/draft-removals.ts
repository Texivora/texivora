import {
  collectionItems,
  draftChanges,
  pageRevisions,
  projectAssets,
  projectCollections,
  projectPages,
} from '@texivora/database/schema';
import {
  AppDraftError,
  type Component,
  componentReaches,
  itemReferences,
  PageEditError,
  PageSlugTakenError,
  pageAddressSlug,
  pageRoleOf,
  type Variable,
} from '@texivora/kernel';
import { and, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import type { SavedCollection } from './collections';
import { Database } from './database';
import { joinedCollections } from './draft-collection-changes';
import { DraftCollections } from './draft-collections';
import { componentVersion, joinedComponents } from './draft-components';
import { DraftData } from './draft-data';
import { DraftItems, itemName } from './draft-items';
import { withoutRemoved } from './draft-overlay';
import {
  changeOf,
  type Draft,
  type DraftContents,
  type DraftPage,
  type DraftRemoval,
  DraftStore,
  draftUnchanged,
  refuse,
  roomInDraft,
} from './draft-store';
import { joinedVariables, variableVersion } from './draft-variables';
import { ElementLimits } from './element-limits';
import { Execution } from './execution';
import { savedComponents } from './saved-components';
import { appPages, savedPages } from './saved-pages';
import { Storage } from './storage';
import { Variables } from './variables';

/** How much of a project one draft deletes. */
export const maximumRemovals = 50;

type SavedPage = Effect.Success<ReturnType<typeof appPages>>[number];
/** What a project has, as it is without a draft. */
type SavedProject = {
  pages: readonly SavedPage[];
  components: readonly Component[];
  variables: readonly Variable[];
  collections: readonly SavedCollection[];
};
/** What a draft does that counts, with the IDs of what stays in it. */
type CountedChanges = {
  /** The app of the draft, whose pages need no app in their name. */
  appId: string;
  pages: readonly DraftPage[];
  drafted: DraftContents;
  left: readonly string[];
};
/** Something that a draft deletes, as the project has it now. */
export type Removal = DraftRemoval & {
  /** For a page, or an item. */
  address: string | undefined;
  /** For a collection, how many live items go with it. */
  items: number | undefined;
  changedSince: boolean;
  /** Its saved revision, where it has one of its own. */
  saved: number | undefined;
  /** For an item, the revision that sites show, if they do. */
  published: number | null | undefined;
  /** For an image, where its file is. */
  file: string | undefined;
};

function names(list: readonly { name: string }[]) {
  return [...new Set(list.map(({ name }) => name))].join(', ');
}

/** The same for an agent, which finds each by what it is. */
function labels(list: readonly { name: string; type?: string | undefined }[]) {
  return [
    ...new Set(
      list.map(({ name, type }) => (type ? `${name} (${type})` : name)),
    ),
  ].join(', ');
}

/**
 * A text that is another one once a page, a collection or an item of the
 * project was added, saved or deleted. Components and variables have a
 * revision for the whole project.
 */
function projectState(projectId: string) {
  const states = [
    'project_pages',
    'project_collections',
    'collection_items',
  ].map(
    (table) =>
      sql`(SELECT count(*) || '/' || coalesce(sum(revision), 0) || '/' || count(deleted_at) FROM ${sql.identifier(table)} WHERE application_id = ${projectId})`,
  );

  return sql.join(states, sql` || ' ' || `);
}

/** Whether a text has one of some IDs in it, which nothing else looks like. */
function mentionsOne(text: SQL, ids: string) {
  return sql`EXISTS (SELECT 1 FROM json_each(${ids}) AS gone WHERE instr(${text}, gone.value) > 0)`;
}

/**
 * What agents delete of a project in a draft of changes to an app. Nothing is
 * gone until the person accepts it, and nothing goes that something else still
 * uses.
 */
const makeDraftRemovals = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query } = database;
  const store = yield* DraftStore;
  const storage = yield* Storage;
  const execution = yield* Execution;
  const variablesService = yield* Variables;
  const elementLimits = yield* ElementLimits;
  const draftItems = yield* DraftItems;
  const draftData = yield* DraftData;
  const draftCollections = yield* DraftCollections;
  const { scope, retried } = store;

  /** The images of the library among some IDs. */
  function readImages(projectId: string, ids: readonly string[]) {
    return query(() =>
      db
        .select({
          id: projectAssets.id,
          name: projectAssets.name,
          key: projectAssets.key,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            isNull(projectAssets.deletedAt),
            inArray(projectAssets.id, [...ids]),
          ),
        ),
    );
  }

  /**
   * What a draft deletes, as it is saved now. Something that was deleted since
   * is gone already.
   */
  const readRemovals = Effect.fnUntraced(function* (
    projectId: string,
    removed: readonly DraftRemoval[],
    project: SavedProject,
    /** How many live items the collections among them have. */
    counts: readonly { id: string; items: number }[],
  ) {
    function idsOf(kind: DraftRemoval['kind']) {
      return removed.filter((item) => item.kind === kind).map(({ id }) => id);
    }

    const [imageIds, itemIds] = [idsOf('image'), idsOf('item')];
    const images =
      imageIds.length > 0 ? yield* readImages(projectId, imageIds) : [];
    const items =
      itemIds.length > 0 ? yield* draftItems.readSaved(projectId, itemIds) : [];

    /** Its version now, with what tells people which one it is. */
    function current({ kind, id }: DraftRemoval) {
      const none = {
        address: undefined,
        items: undefined,
        saved: undefined,
        published: undefined,
        file: undefined,
      };

      switch (kind) {
        case 'page': {
          const page = project.pages.find((item) => item.id === id);

          return (
            page && {
              ...none,
              name: page.name,
              version: String(page.revision),
              address: pageRoleOf(page.slug)
                ? undefined
                : pageAddressSlug(page.slug ?? '') || undefined,
              saved: page.revision,
            }
          );
        }

        case 'component': {
          const item = project.components.find((one) => one.id === id);

          return (
            item && {
              ...none,
              name: item.name,
              version: componentVersion(item),
            }
          );
        }

        case 'variable': {
          const item = project.variables.find((one) => one.id === id);

          return (
            item && { ...none, name: item.name, version: variableVersion(item) }
          );
        }

        case 'collection': {
          const item = project.collections.find((one) => one.id === id);

          return (
            item && {
              ...none,
              name: item.name,
              version: String(item.revision),
              address: item.slug,
              items: counts.find((count) => count.id === id)?.items ?? 0,
              saved: item.revision,
            }
          );
        }

        case 'item': {
          const item = items.find((one) => one.id === id);
          const fields = project.collections.find(
            (one) => one.id === item?.collectionId,
          )?.fields;

          return (
            item &&
            fields && {
              ...none,
              name: itemName(fields, {
                slug: item.slug,
                values: JSON.parse(item.draft),
              }),
              version: String(item.revision),
              address: item.slug,
              saved: item.revision,
              published: item.publishedRevision,
            }
          );
        }

        case 'image': {
          const image = images.find((one) => one.id === id);

          return (
            image && {
              ...none,
              name: image.name,
              version: '1',
              file: image.key,
            }
          );
        }
      }
    }

    return removed.flatMap((item): Removal[] => {
      const now = current(item);

      if (!now) {
        return [];
      }

      const { version, ...details } = now;

      return [{ ...item, ...details, changedSince: version !== item.base }];
    });
  });

  /**
   * What would still use things that are to be deleted, anywhere in the
   * project, with the changes that count. Everything refers to others by ID.
   */
  const usersOf = Effect.fnUntraced(
    function* (
      projectId: string,
      targets: readonly Pick<DraftRemoval, 'id' | 'name'>[],
      { appId, pages, drafted, left }: CountedChanges,
    ) {
      if (targets.length === 0) {
        return [];
      }

      const { removed } = drafted;
      const ids = JSON.stringify(targets.map(({ id }) => id));
      const saved = yield* savedPages(
        projectId,
        mentionsOne(sql`${pageRevisions.document}`, ids),
      );
      const otherPages = saved.filter(
        ({ pageId }) =>
          ![...pages, ...removed].some((item) => item.id === pageId),
      );
      const { components } = yield* savedComponents(projectId);
      const { variables } = yield* variablesService.currentVariables(projectId);
      const project = yield* variablesService.backendCollections(projectId);
      const collections = joinedCollections(
        project.saved,
        drafted.collections,
        removed,
      );
      const draftedItems = (yield* draftItems.readItems(
        drafted.draftId,
        collections,
      )).filter(({ id }) => !left.includes(id));
      const mentioned = yield* query(() =>
        db
          .select({
            id: collectionItems.id,
            collectionId: collectionItems.collectionId,
            slug: collectionItems.slug,
            draft: collectionItems.draft,
            published: collectionItems.published,
          })
          .from(collectionItems)
          .where(
            and(
              eq(collectionItems.applicationId, projectId),
              // Those for designing only copy live ones or are samples. Agents
              // cannot change them, so they do not keep an image or a page.
              eq(collectionItems.environment, 'live'),
              isNull(collectionItems.deletedAt),
              or(
                mentionsOne(sql`${collectionItems.draft}`, ids),
                mentionsOne(
                  sql`coalesce(${collectionItems.published}, '')`,
                  ids,
                ),
              ),
            ),
          ),
      );
      const items = [
        ...draftedItems.map((item) => ({ ...item, versions: [item.values] })),
        ...mentioned
          .filter(
            ({ id }) =>
              ![...draftedItems, ...removed].some((item) => item.id === id),
          )
          .map(({ draft, published, ...item }) => {
            const values = JSON.parse(draft);

            return {
              ...item,
              values,
              versions: [values, JSON.parse(published ?? '{}')],
            };
          }),
      ];

      const users = [
        ...otherPages.map(
          ({ pageId, page, app, partId, archived, document }) => ({
            id: pageId,
            name: partId === appId ? page : `${app} / ${page}`,
            type: archived ? 'archived app' : undefined,
            content: document as unknown,
          }),
        ),
        ...pages.map(({ id, name, document }) => ({
          id,
          name,
          content: document,
        })),
        ...joinedComponents(
          components.components,
          drafted.components,
          removed,
        ).map(({ id, name, props, design }) => ({
          id,
          name,
          type: 'component',
          content: { props, design },
        })),
        ...joinedVariables(variables.variables, drafted.variables, removed).map(
          ({ id, name, source }) => ({
            id,
            name,
            type: 'variable',
            content: source,
          }),
        ),
        ...collections.map(({ id, name, fields }) => ({
          id,
          name,
          type: 'collection',
          content: fields,
        })),
        ...items.flatMap((item) => {
          const collection = collections.find(
            ({ id }) => id === item.collectionId,
          );

          if (!collection) {
            return [];
          }

          const fields = [...collection.fields];

          return [
            {
              id: item.id,
              name: `${itemName(fields, item)} in ${collection.name}`,
              // Values of fields that are gone are kept, but show nowhere.
              content: item.versions
                .map((values) => itemReferences(fields, values))
                .map((references) => [
                  references.assetIds,
                  references.pageIds,
                  references.items.map(({ itemId }) => itemId),
                ]),
            },
          ];
        }),
      ].map(({ content, ...user }) => ({
        ...user,
        text: JSON.stringify(content),
      }));

      return targets.flatMap((target) => {
        const its = users.filter(
          ({ id, text }) => id !== target.id && text.includes(target.id),
        );

        return its.length > 0 ? [{ target, users: its }] : [];
      });
    },
    Effect.provideService(Database, database),
  );

  /** What is saved of something that an agent wants to delete. */
  const findSaved = Effect.fnUntraced(
    function* (
      projectId: string,
      { app }: Draft,
      kind: DraftRemoval['kind'],
      id: string,
      collections: readonly SavedCollection[],
    ) {
      const missing = Effect.fail(new AppDraftError({ reason: kind }));

      switch (kind) {
        case 'page': {
          const page = (yield* appPages(projectId, app.id)).find(
            (item) => item.id === id,
          );

          return page
            ? { name: page.name, base: String(page.revision) }
            : yield* missing;
        }

        case 'component': {
          const { components } = yield* savedComponents(projectId);
          const item = components.components.find((one) => one.id === id);

          return item && componentReaches(item, app.id)
            ? { name: item.name, base: componentVersion(item) }
            : yield* missing;
        }

        case 'variable': {
          const { variables } =
            yield* variablesService.currentVariables(projectId);
          const item = variables.variables.find((one) => one.id === id);

          return item && (yield* draftData.reachesApp(projectId, app.id, item))
            ? { name: item.name, base: variableVersion(item) }
            : yield* missing;
        }

        case 'collection': {
          const item = collections.find((one) => one.id === id);

          return item
            ? { name: item.name, base: String(item.revision) }
            : yield* missing;
        }

        case 'item': {
          const [item] = yield* draftItems.readSaved(projectId, [id]);
          const collection = collections.find(
            (one) => one.id === item?.collectionId,
          );

          return item && collection
            ? {
                name: itemName(collection.fields, {
                  slug: item.slug,
                  values: JSON.parse(item.draft),
                }),
                base: String(item.revision),
                collectionId: collection.id,
              }
            : yield* missing;
        }

        case 'image': {
          const [image] = yield* readImages(projectId, [id]);

          return image ? { name: image.name, base: '1' } : yield* missing;
        }
      }
    },
    Effect.provideService(Database, database),
  );

  /** Takes a change back, or something that only the draft has out of it. */
  const takeOut = Effect.fnUntraced(function* (
    projectId: string,
    { id: draftId, app, edits, removed }: Draft,
    kind: DraftRemoval['kind'],
    id: string,
  ) {
    if (kind === 'page' && edits) {
      const pages = yield* store.readPages(draftId);

      yield* requirePage(
        projectId,
        app.id,
        pages.filter((page) => page.id !== id),
        removed,
      );
    }

    switch (kind) {
      case 'collection':
        return yield* draftCollections.removeCollection(projectId, draftId, id);
      case 'variable':
        return yield* draftData.removeVariable(projectId, draftId, id);
      default:
        return yield* store.removeChange(projectId, draftId, kind, id);
    }
  });

  /**
   * Has a draft delete something. What only the draft has just leaves it. What
   * the project has goes once the person accepts that, with any changes the
   * draft makes to it.
   */
  const remove = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    kind: DraftRemoval['kind'],
    id: string,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const current = yield* store.readDraft(projectId, draftId);
    const own = current.changes.find(
      (item) => item.kind === kind && item.id === id,
    );

    if (!current.edits || own?.isNew) {
      yield* takeOut(projectId, current, kind, id);

      return { isDeleted: false };
    }

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, saved } = yield* draftItems.open(
          projectId,
          draftId,
        );

        if (draft.removed.some((item) => item.id === id)) {
          return { isDeleted: true };
        }

        if (draft.removed.length >= maximumRemovals) {
          return yield* refuse(
            `A draft deletes up to ${maximumRemovals} things. The person can accept these first.`,
          );
        }

        const removal: DraftRemoval = {
          kind,
          id,
          revision: 1,
          ...(yield* findSaved(projectId, draft, kind, id, saved)),
        };
        const removed = [...drafted.removed, removal];
        const pages = (yield* store.readPages(draftId)).filter(
          (page) => page.id !== id,
        );

        if (kind === 'page') {
          yield* requirePage(projectId, draft.app.id, pages, removed);
        }

        yield* elementLimits.requireKept(projectId, {
          removed: [id],
          components: (all) => all.filter((item) => item.id !== id),
        });

        const [used] = yield* usersOf(projectId, [removal], {
          appId: draft.app.id,
          pages,
          drafted: {
            ...drafted,
            components: drafted.components.filter((item) => item.id !== id),
            collections: drafted.collections.filter((item) => item.id !== id),
            variables: drafted.variables.filter((item) => item.id !== id),
            removed,
          },
          left: [id],
        });

        if (used) {
          return yield* refuse(
            `Others still use ${removal.name}. Change them first: ${labels(used.users)}.`,
          );
        }

        const { id: _, revision, ...document } = removal;
        const itsItems = sql`${draftChanges.document} ->> '$.collectionId' = ${id}`;

        yield* store.writeDraft(
          projectId,
          draftId,
          sql`${draftUnchanged(draft)} AND ${roomInDraft(draftId, 'removal', maximumRemovals)}`,
          [
            // A collection goes with what the draft does to its items.
            db
              .delete(draftChanges)
              .where(
                or(
                  changeOf(draftId, kind, id),
                  and(
                    eq(draftChanges.draftId, draftId),
                    inArray(draftChanges.kind, ['item', 'removal']),
                    itsItems,
                  ),
                ),
              ),
            db.insert(draftChanges).values({
              draftId,
              kind: 'removal',
              resourceId: id,
              revision,
              document: JSON.stringify(document),
            }),
          ],
        );

        return { isDeleted: true };
      }),
    );
  });

  /** Refuses to leave an app without a page that is not for errors. */
  const requirePage = Effect.fnUntraced(
    function* (
      projectId: string,
      partId: string,
      pages: readonly DraftPage[],
      removed: readonly { id: string }[],
    ) {
      const saved = yield* appPages(projectId, partId);
      const rest = [
        ...withoutRemoved(saved, removed).filter(
          ({ slug }) => !pageRoleOf(slug),
        ),
        ...pages.filter(({ base }) => base === undefined),
      ];

      if (rest.length === 0) {
        return yield* Effect.fail(new AppDraftError({ reason: 'last' }));
      }
    },
    Effect.provideService(Database, database),
  );

  /**
   * Takes back what a draft does to one thing: a deletion, a change, or
   * something new.
   */
  const undoChange = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    id: string,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const { draft, drafted } = yield* draftItems.open(projectId, draftId);
    // The first page of a project has the ID of its app.
    const change = draft.changes.find(
      (item) => item.id === id && !['app', 'edits'].includes(item.kind),
    );

    if (!change) {
      return yield* refuse(
        'The draft does nothing to this ID. read_project lists what it changes.',
      );
    }

    // Nothing in the draft depends on the redirects or the name of its app.
    if (change.kind === 'redirects' || change.kind === 'name') {
      return yield* retried(
        store.writeDraft(projectId, draftId, draftUnchanged(draft), [
          db.delete(draftChanges).where(changeOf(draftId, change.kind, id)),
        ]),
      );
    }

    if (change.kind !== 'removal') {
      const [used] = change.isNew
        ? []
        : yield* usersOf(projectId, drafted.removed, {
            appId: draft.app.id,
            pages: (yield* store.readPages(draftId)).filter(
              (page) => page.id !== id,
            ),
            drafted: {
              ...drafted,
              components: drafted.components.filter((item) => item.id !== id),
              collections: drafted.collections.filter((item) => item.id !== id),
              variables: drafted.variables.filter((item) => item.id !== id),
            },
            left: [id],
          });

      if (used) {
        return yield* refuse(
          `Without this change, ${labels(used.users)} would use ${used.target.name} again, which the draft deletes. Take that back first.`,
        );
      }

      return yield* takeOut(
        projectId,
        draft,
        change.kind as DraftRemoval['kind'],
        id,
      );
    }

    const [taken] = yield* query(() =>
      db
        .select({ id: draftChanges.resourceId })
        .from(draftChanges)
        .innerJoin(projectPages, eq(projectPages.id, id))
        .where(
          and(
            eq(draftChanges.draftId, draftId),
            eq(draftChanges.kind, 'page'),
            sql`${draftChanges.document} ->> '$.slug' = ${projectPages.slug}`,
          ),
        ),
    );

    if (taken) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    const removed = drafted.removed.filter((item) => item.id !== id);
    const [used] = yield* usersOf(projectId, removed, {
      appId: draft.app.id,
      pages: yield* store.readPages(draftId),
      drafted: { ...drafted, removed },
      left: [],
    });

    if (used) {
      return yield* refuse(
        `${labels(used.users)} would use ${used.target.name} again, which the draft deletes too. Take that back first.`,
      );
    }

    yield* retried(
      store.writeDraft(projectId, draftId, draftUnchanged(draft), [
        db.delete(draftChanges).where(changeOf(draftId, 'removal', id)),
      ]),
    );
  });

  /**
   * Refuses to delete what something else would still use, because a change
   * is left out or because it was saved since. It returns whether nothing was
   * saved anywhere in the project after it looked.
   */
  const requireUnused = Effect.fnUntraced(function* (
    projectId: string,
    counted: CountedChanges,
  ) {
    if (counted.drafted.removed.length === 0) {
      return sql`TRUE`;
    }

    const state = projectState(projectId);
    const [before] = yield* query(() =>
      db.all<{ state: string }>(sql`SELECT ${state} AS state`),
    );
    const [used] = yield* usersOf(projectId, counted.drafted.removed, counted);

    if (!used) {
      return sql`${state} = ${before!.state}`;
    }

    const { target, users } = used;
    const leftOut = users.filter(({ id }) => counted.left.includes(id));

    return yield* Effect.fail(
      new PageEditError({
        problem:
          leftOut.length > 0
            ? `${target.name} cannot be deleted while ${names(leftOut)} would still use it. Accept the change to ${names(leftOut)} too, or leave ${target.name} out.`
            : `${target.name} cannot be deleted, because ${names(users)} uses it by now. Leave ${target.name} out, or ask your agent to change ${names(users)} first.`,
      }),
    );
  });

  /**
   * What deletes the pages, collections, items and images, and what that
   * depends on. Components and variables go when those are saved.
   */
  function acceptance(
    projectId: string,
    removals: readonly Removal[],
    now: Date,
  ) {
    function rowsOf(kind: DraftRemoval['kind']) {
      return JSON.stringify(
        removals
          .filter((item) => item.kind === kind)
          .map(({ id, saved, published }) => ({ id, saved, published })),
      );
    }

    const chosen = {
      page: rowsOf('page'),
      collection: rowsOf('collection'),
      item: rowsOf('item'),
      image: rowsOf('image'),
    };
    const among = (column: SQL, rows: string) =>
      sql`${column} IN (SELECT value ->> '$.id' FROM json_each(${rows}))`;
    const deletedAt = now;
    const statements: BatchItem<'sqlite'>[] = [];

    if (chosen.page !== '[]') {
      statements.push(
        db
          .update(projectPages)
          .set({ deletedAt })
          .where(
            and(
              eq(projectPages.applicationId, projectId),
              among(sql`${projectPages.id}`, chosen.page),
            ),
          ),
      );
    }

    if (chosen.collection !== '[]') {
      statements.push(
        db
          .update(projectCollections)
          .set({ deletedAt })
          .where(
            and(
              eq(projectCollections.applicationId, projectId),
              among(sql`${projectCollections.id}`, chosen.collection),
            ),
          ),
      );
    }

    if (chosen.item !== '[]') {
      statements.push(
        db
          .update(collectionItems)
          .set({ deletedAt })
          .where(
            and(
              eq(collectionItems.applicationId, projectId),
              eq(collectionItems.environment, 'live'),
              among(sql`${collectionItems.id}`, chosen.item),
            ),
          ),
      );
    }

    if (chosen.image !== '[]') {
      statements.push(
        db
          .update(projectAssets)
          .set({ deletedAt })
          .where(
            and(
              eq(projectAssets.applicationId, projectId),
              among(sql`${projectAssets.id}`, chosen.image),
            ),
          ),
      );
    }

    return {
      guard: sql`NOT EXISTS (SELECT 1 FROM json_each(${chosen.collection}) seen WHERE NOT EXISTS (SELECT 1 FROM project_collections WHERE id = seen.value ->> '$.id' AND revision = seen.value ->> '$.saved' AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${chosen.item}) seen WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = seen.value ->> '$.id' AND environment = 'live' AND revision = seen.value ->> '$.saved' AND published_revision IS seen.value ->> '$.published' AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${chosen.image}) seen WHERE NOT EXISTS (SELECT 1 FROM project_assets WHERE id = seen.value ->> '$.id' AND deleted_at IS NULL))`,
      statements,
    };
  }

  /** Deletes the files once the images are gone. Sites have their own copies. */
  function deleteFiles(removals: readonly Removal[]) {
    return Effect.forEach(
      removals.flatMap(({ file }) => file ?? []),
      (key) =>
        storage
          .remove(key)
          .pipe(
            Effect.catchCause(() =>
              Effect.sync(() =>
                execution.logger.diagnostic('project_asset.cleanup_failed'),
              ),
            ),
          ),
      { concurrency: 5, discard: true },
    );
  }

  return {
    remove,
    undoChange,
    readRemovals,
    requireUnused,
    acceptance,
    deleteFiles,
  };
});

export class DraftRemovals extends Context.Service<DraftRemovals>()(
  '@texivora/backend/DraftRemovals',
  { make: makeDraftRemovals },
) {
  static layer = Layer.effect(DraftRemovals, DraftRemovals.make);
}
