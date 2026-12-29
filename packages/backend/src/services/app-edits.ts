import { draftChanges, drafts, projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  type CollectionFields,
  type Component,
  changedFields,
  componentChanges,
  hasPageAt,
  itemReferences,
  newlyRequiredFields,
  nodeActions,
  type PageDocument,
  PageEditError,
  PageSlugTakenError,
  pageAddressSlug,
  pageChanges,
  pageRoleOf,
  redirectDestination,
  redirectSources,
  type SiteRedirect,
  slugFromName,
  type Variable,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, eq, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { findApprovedAgent } from '../agents/approved';
import { variableSource } from '../agents/outline';
import { Config } from '../config/config';
import { AppDrafts, asPage, settingNames } from './app-drafts';
import { Collections, type SavedCollection, someExamples } from './collections';
import { Database } from './database';
import {
  convertedValues,
  fieldEdits,
  fillingIn,
  isReordered,
  joinedCollections,
} from './draft-collection-changes';
import {
  componentPage,
  componentVersion,
  joinedComponents,
} from './draft-components';
import { DraftData } from './draft-data';
import {
  fieldChanges,
  pagesOfCollection,
  readNames,
} from './draft-item-changes';
import {
  DraftItems,
  type ItemEdits,
  itemName,
  itemsUnchanged,
} from './draft-items';
import { DraftName } from './draft-name';
import { withoutRemoved } from './draft-overlay';
import {
  addPages,
  addRevisions,
  changePages,
  withChanges,
} from './draft-pages';
import {
  draftChangedAt,
  draftExpiry,
  insertDraft,
  openAppDrafts,
} from './draft-records';
import {
  DraftRedirects,
  joinedRedirects,
  requireRedirects,
} from './draft-redirects';
import { DraftRemovals, type Removal } from './draft-removals';
import {
  countChange,
  type Draft,
  type DraftCollection,
  type DraftComponent,
  type DraftContents,
  type DraftPage,
  DraftStore,
  type DraftVariable,
  refuse,
  versionOf,
} from './draft-store';
import {
  joinedVariables,
  ownColumns,
  pagesOfVariable,
  unreadableVariables,
  variableVersion,
} from './draft-variables';
import { addressedPages, DrawnSites, type UndrawnPage } from './drawn-sites';
import { knownFields } from './field-conversions';
import { activeAppPart } from './parts';
import { savedComponents } from './saved-components';
import { appPages } from './saved-pages';
import { pageFile, SitePages, shownImages, siteFiles } from './site-pages';
import { Variables } from './variables';

type SavedPage = Effect.Success<ReturnType<typeof appPages>>[number];

/**
 * A changed page with the address that publishing gave the saved one since, if
 * that is the one its name gives it anyway.
 */
function addressedPage(page: DraftPage, saved: SavedPage) {
  const own = saved.slug && pageAddressSlug(saved.slug);

  return page.slug === null && own === slugFromName(page.name)
    ? { ...page, slug: saved.slug }
    : page;
}

/** What a draft changes about the app itself, with what it has now. */
type Settings = {
  name: { id: string; name: string; before: string } | undefined;
  redirects:
    | {
        id: string;
        redirects: readonly SiteRedirect[];
        removed: readonly string[];
        before: readonly SiteRedirect[];
      }
    | undefined;
};

/** Each redirect that a draft adds, changes or takes out. */
function redirectEdits({
  redirects,
  removed,
  before,
}: NonNullable<Settings['redirects']>) {
  return [
    ...redirects.map(({ source, target }) => ({
      source,
      target,
      before: before.find((item) => item.source === source)?.target,
    })),
    // Someone can have taken it out themselves meanwhile.
    ...before
      .filter(({ source }) => removed.includes(source))
      .map(({ source, target }) => ({
        source,
        target: undefined,
        before: target,
      })),
  ];
}

/** Whether items lose values, or lack some, once a collection has these fields. */
function changesItems(before: SavedCollection, fields: CollectionFields) {
  return (
    changedFields(knownFields(before), fields).length > 0 ||
    newlyRequiredFields(before.fields, fields).length > 0
  );
}

/** Whether something in a draft changes what the project has already. */
function isChange({ base }: { base?: string | number | undefined }) {
  return base !== undefined;
}

/**
 * The version of a draft and of what it changes. A person who accepts it has
 * seen both, so nothing they saved since is replaced unseen.
 */
function editsVersion(
  { changes }: Draft,
  pages: readonly SavedPage[],
  components: readonly Component[],
  variables: readonly Variable[],
  collections: readonly SavedCollection[],
  { collections: filled, items }: ItemEdits,
  removals: readonly Removal[],
  settings: Settings,
  states: readonly { id: string; state: string }[],
) {
  return versionOf([
    ...changes,
    ...states.map(({ id, state }) => ({ id, revision: state })),
    ...[settings.name, settings.redirects].flatMap((item) =>
      item ? [{ id: item.id, revision: JSON.stringify(item.before) }] : [],
    ),
    // What items are in counts too, as its fields say what they hold.
    ...collections.filter(({ id }) =>
      [...changes, ...filled].some((item) => item.id === id),
    ),
    ...items.flatMap(({ before }) =>
      before
        ? [
            {
              id: before.id,
              // Publishing an item, or taking it back, keeps its revision.
              revision: `${before.revision}/${before.publishedRevision ?? ''}`,
            },
          ]
        : [],
    ),
    ...removals.flatMap(({ id, saved, published }) =>
      saved ? [{ id, revision: `${saved}/${published ?? ''}` }] : [],
    ),
    ...[
      ...pages.map(({ id, revision, slug }) => ({
        id,
        // Publishing gives a page its address without a new revision.
        revision: `${revision}/${slug ?? ''}`,
      })),
      ...components.map((item) => ({
        id: item.id,
        revision: componentVersion(item),
      })),
      ...variables.map((item) => ({
        id: item.id,
        revision: variableVersion(item),
      })),
    ].filter(({ id }) => changes.some((change) => change.id === id)),
  ]);
}

/** The names of the pages that show a component, also inside others. */
function pagesWith(
  componentId: string,
  pages: readonly UndrawnPage[],
  components: readonly Component[],
) {
  const holders = new Set([componentId]);

  function holds({ nodes }: PageDocument) {
    return nodes.some(
      (node) => node.type === 'component' && holders.has(node.component),
    );
  }

  // Each pass finds the components one level further out.
  for (let size = 0; size !== holders.size; ) {
    size = holders.size;

    for (const { id, design } of components) {
      if (holds(design)) {
        holders.add(id);
      }
    }
  }

  return pages.flatMap(({ name, document }) => (holds(document) ? [name] : []));
}

/**
 * A page to look at an item on: its own if it has one, since a list can leave
 * it out, or else the first that shows items of its collection.
 */
function itemFile(
  pages: readonly UndrawnPage[],
  collectionId: string,
  slug: string,
  fileOf: (pageId: string, item?: string) => string | undefined,
) {
  const isOwn = ({ document }: UndrawnPage) =>
    document.itemsOf === collectionId;

  return [
    ...pages.filter(isOwn).map(({ id }) => fileOf(id, slug)),
    ...pages.filter((page) => !isOwn(page)).map(({ id }) => fileOf(id)),
  ].find(Boolean);
}

/** Refuses items that point at a new one that is left out. */
function requireItems({ collections, items }: ItemEdits, chosen: ItemEdits) {
  const leftOut = items.filter(
    (item) => !item.before && !chosen.items.includes(item),
  );

  for (const item of chosen.items) {
    const { fields } = collections.find(({ id }) => id === item.collectionId)!;
    const target = itemReferences(fields, item.values).items.flatMap(
      ({ itemId }) => leftOut.filter(({ id }) => id === itemId),
    )[0];

    if (target) {
      const others = collections.find(({ id }) => id === target.collectionId)!;
      const name = itemName(others.fields, target);

      return refuse(
        `${itemName(fields, item)} points at ${name}, which is new and left out. Accept ${name} too.`,
      );
    }
  }

  return Effect.void;
}

/** A variable's data as someone would write it, with its query's inputs. */
function sourceText(
  variable: Variable,
  collections: readonly QueryCollection[],
) {
  const { source } = variable;
  const inputs =
    source.type === 'query'
      ? Object.entries(source.inputs).map(([name, input]) =>
          input.type === 'value'
            ? `:${name} is ${JSON.stringify(input.value)}`
            : `:${name} is ${input.name} in the address`,
        )
      : [];

  return [variableSource(variable, collections), ...inputs].join('\n');
}

/**
 * Refuses to accept some changes when variables could then not be read:
 * because a collection has something new that is left out, or no longer has
 * what they read.
 */
function requireCollections(
  saved: { variables: readonly Variable[]; collections: SavedCollection[] },
  drafted: DraftContents,
  accepted: DraftContents,
) {
  const variables = joinedVariables(
    saved.variables,
    accepted.variables,
    accepted.removed,
  );
  const broken = unreadableVariables(variables, saved.collections);
  const all = joinedCollections(saved.collections, drafted.collections);
  const unreadable = unreadableVariables(
    variables,
    joinedCollections(
      saved.collections,
      accepted.collections,
      accepted.removed,
    ),
  );
  const [waiting] = unreadable.filter(
    (item) => !unreadableVariables([item], all).length,
  );
  const [losing] = unreadable.filter(
    (item) =>
      !broken.includes(item) ||
      accepted.variables.some(({ id }) => id === item.id),
  );

  /** The changed collections among some that a variable reads. */
  function namesOf(collections: readonly DraftCollection[], item: Variable) {
    const source = JSON.stringify(item.source);

    return collections
      .filter((collection) => isChange(collection))
      .filter(({ id }) => source.includes(id))
      .map(({ name }) => name)
      .join(', ');
  }

  if (waiting) {
    const leftOut = drafted.collections.filter(
      (item) => !accepted.collections.includes(item),
    );
    const names = namesOf(leftOut, waiting);

    return refuse(
      `${waiting.name} reads something that is new in ${names} and left out. Accept the change to ${names} too.`,
    );
  }

  const names = losing && namesOf(accepted.collections, losing);

  // Without one, the project itself no longer has what the variable reads.
  return losing && names
    ? refuse(
        `${losing.name} reads something that ${names} would no longer have. Accept the change to ${losing.name} too, or leave ${names} out.`,
      )
    : Effect.void;
}

/** Refuses pages that link to a new one that is left out. */
function requireLinks(
  accepted: readonly { name: string; document: PageDocument }[],
  leftOut: readonly DraftPage[],
) {
  for (const { name, document } of accepted) {
    const target = document.nodes
      .flatMap(nodeActions)
      .flatMap((action) =>
        action.type === 'navigate'
          ? leftOut.filter(({ id }) => id === action.pageId)
          : [],
      )[0];

    if (target) {
      return Effect.fail(
        new PageEditError({
          problem: `${name} links to ${target.name}, which is new and left out. Accept ${target.name} too.`,
        }),
      );
    }
  }

  return Effect.void;
}

/** Refuses redirects to an address that only a page left out would have. */
function requireTargets(
  redirects: readonly SiteRedirect[],
  leftOut: readonly { name: string; assigned: string }[],
  slugs: readonly string[],
) {
  for (const { source, target } of redirects) {
    const page = hasPageAt(slugs, target)
      ? undefined
      : leftOut.find(
          ({ assigned }) => assigned && hasPageAt([assigned], target),
        );

    if (page) {
      return refuse(
        `The redirect from ${source} leads to ${target}, an address that ${page.name} gets in this draft. Accept ${page.name} too.`,
      );
    }
  }

  return Effect.void;
}

/**
 * Refuses to change a redirect that works for a page that is not live yet.
 * Redirects count at once, so visitors would find nothing there until someone
 * publishes.
 */
function requireLive(
  change: NonNullable<Settings['redirects']>,
  slugs: readonly (string | null)[],
  live: readonly (string | null)[],
) {
  const redirects = joinedRedirects(change.before, change);
  const waiting = redirectEdits(change).find(({ source }) => {
    const applied = redirectSources(source);
    const destination = redirectDestination(source, redirects, live);

    return (
      destination !== undefined &&
      hasPageAt(slugs, destination) &&
      !hasPageAt(live, destination) &&
      // Until its page goes, a redirect from a live address does nothing.
      !hasPageAt(live, source) &&
      change.before.some((item) => applied.includes(item.source))
    );
  });

  return waiting
    ? refuse(
        `Visitors to ${waiting.source} would find nothing until the site is published, because the page that they get then is not live yet. Leave the redirects out, publish the site, and then accept them.`,
      )
    : Effect.void;
}

/**
 * Changes that agents draft to an app that is there. The person they are for
 * looks at each of them before and after, and accepts all of them or only
 * some.
 */
const makeAppEdits = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query, commit } = database;
  const store = yield* DraftStore;
  const appDrafts = yield* AppDrafts;
  const draftData = yield* DraftData;
  const draftItems = yield* DraftItems;
  const draftRemovals = yield* DraftRemovals;
  const draftRedirects = yield* DraftRedirects;
  const draftName = yield* DraftName;
  const variablesService = yield* Variables;
  const collectionsService = yield* Collections;
  const drawnSites = yield* DrawnSites;
  const sitePages = yield* SitePages;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);
  const { scope } = store;

  /** Fails unless the project has this Web app, and it is not archived. */
  const requireApp = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const [app] = yield* query(() =>
      db
        .select({ name: projectParts.name })
        .from(projectParts)
        .where(
          and(
            eq(projectParts.id, partId),
            eq(projectParts.kind, 'web'),
            activeAppPart(projectId, partId),
          ),
        ),
    );

    return app ?? (yield* Effect.fail(new AppDraftError({ reason: 'app' })));
  });

  /** The redirects a draft changes, beside those the site has now. */
  const readRedirects = Effect.fnUntraced(function* ({
    id: draftId,
    app,
    redirects: change,
  }: Draft) {
    if (!change) {
      return undefined;
    }

    const { redirects, removed = [] } =
      yield* draftRedirects.readRedirects(draftId);
    const before = yield* draftRedirects.readSaved(app.id);

    return { id: change.id, redirects, removed, before };
  });

  /** A draft with the app it changes, both as they are now. */
  const open = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const draft = yield* store.readDraft(projectId, draftId);

    if (!draft.edits) {
      return yield* Effect.fail(new AppDraftError({ reason: 'missing' }));
    }

    const { name } = yield* requireApp(projectId, draft.app.id);
    const saved = yield* appPages(projectId, draft.app.id).pipe(
      Effect.provideService(Database, database),
    );
    const {
      revision: componentsRevision,
      components: { components },
    } = yield* savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
    );
    const {
      revision: variablesRevision,
      variables: { variables },
    } = yield* variablesService.currentVariables(projectId);
    const pages = yield* store.readPages(draftId);
    const drafted = yield* store.readDrafted(draftId, draft.app.id);
    const { collections, saved: savedCollections } =
      yield* variablesService.backendCollections(projectId, drafted);
    const items = yield* draftItems.readEdits(projectId, {
      draft,
      collections,
      saved: savedCollections,
    });
    // What saving their fields, or deleting them, does to their items is up to
    // the items there are.
    const states = yield* draftItems.readStates([
      ...drafted.removed.flatMap(({ kind, id }) =>
        kind === 'collection' ? [id] : [],
      ),
      ...drafted.collections.flatMap(({ id, fields }) => {
        const before = savedCollections.find((item) => item.id === id);

        return before && changesItems(before, [...fields]) ? [id] : [];
      }),
    ]);
    const removals = yield* draftRemovals.readRemovals(
      projectId,
      drafted.removed,
      { pages: saved, components, variables, collections: savedCollections },
      states,
    );
    const settings: Settings = {
      name: draft.renamed && {
        id: draft.renamed.id,
        name: draft.renamed.name,
        before: name,
      },
      redirects: yield* readRedirects(draft),
    };

    return {
      draft,
      name,
      saved,
      components,
      componentsRevision,
      variables,
      variablesRevision,
      collections,
      savedCollections,
      items,
      removals,
      settings,
      states,
      // As the app lists them, with the new ones last. Someone can delete a
      // page while an agent changes it, and that is final.
      pages: [
        ...saved.flatMap((own) =>
          pages
            .filter((page) => page.id === own.id && isChange(page))
            .map((page) => addressedPage(page, own)),
        ),
        ...pages.filter((page) => !isChange(page)),
      ],
      drafted: {
        ...drafted,
        // The same goes for everything else.
        components: drafted.components.filter(
          (item) =>
            !isChange(item) || components.some(({ id }) => id === item.id),
        ),
        variables: drafted.variables.filter(
          (item) =>
            !isChange(item) || variables.some(({ id }) => id === item.id),
        ),
        collections: drafted.collections.filter(
          (item) =>
            !isChange(item) ||
            savedCollections.some(({ id }) => id === item.id),
        ),
        removed: removals,
      },
      version: editsVersion(
        draft,
        saved,
        components,
        variables,
        savedCollections,
        items,
        removals,
        settings,
        states,
      ),
    };
  });

  /** An app's site as publishing these pages now would make it. */
  const draw = Effect.fnUntraced(function* (
    project: { id: string; name: string; description: string },
    partId: string,
    pages: readonly UndrawnPage[],
    drafted?: DraftContents,
  ) {
    const { site, drawn } = yield* drawnSites.drawSite(
      project,
      partId,
      pages,
      drafted,
    );
    const images = yield* sitePages.libraryImages(
      project.id,
      shownImages(drawn),
      drafted?.draftId,
    );

    return {
      files: siteFiles(site, drawn, images),
      fileOf: (pageId: string, item?: string) =>
        pageFile(site, drawn, pageId, item),
    };
  });

  /** The same for the items of a draft that are not left out themselves. */
  const requireItemLinks = Effect.fnUntraced(function* (
    draftId: string,
    leftOut: readonly DraftPage[],
    left: readonly string[],
  ) {
    const items = (yield* store.readDocuments(draftId, ['item'])).filter(
      ({ id }) => !left.includes(id),
    );
    const target = leftOut.find(({ id }) =>
      items.some(({ document }) => document.includes(id)),
    );

    if (target) {
      return yield* Effect.fail(
        new PageEditError({
          problem: `An item links to ${target.name}, which is new and left out. Accept ${target.name} too.`,
        }),
      );
    }
  });

  /**
   * Refuses to accept some changes when a column that pages show then comes or
   * goes without them.
   */
  const requireVariables = Effect.fnUntraced(function* (
    projectId: string,
    saved: { variables: readonly Variable[]; collections: SavedCollection[] },
    { variables, collections }: DraftContents,
    accepted: DraftContents,
    pages: readonly DraftPage[],
  ) {
    const all = joinedCollections(saved.collections, collections);
    const changed = variables.filter(isChange).map((item) => ({
      item,
      own: { variable: item, collections: all },
      before: {
        variable: saved.variables.find(({ id }) => id === item.id)!,
        collections: saved.collections,
      },
      isAccepted: accepted.variables.includes(item),
    }));
    const missing = yield* draftData.columnsOnlyIn(
      projectId,
      changed.map(({ own, before, isAccepted }) =>
        isAccepted ? [before, own] : [own, before],
      ),
      accepted,
      pages,
    );

    for (const [index, { item, isAccepted }] of changed.entries()) {
      const [first] = missing[index]!;

      if (first) {
        const { page, column } = first;

        return yield* Effect.fail(
          new PageEditError({
            problem: isAccepted
              ? `${page} shows ${column}, which ${item.name} would no longer have. Accept the change to ${page} too, or leave ${item.name} out.`
              : `${page} shows ${column}, which is new in ${item.name} and left out. Accept ${item.name} too.`,
          }),
        );
      }
    }
  });

  /** Starts a draft of changes to an app. It has none yet. */
  const startEdits = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const agent = yield* store.requireAgent;
    const { actor, audit, authorized } = yield* scope(projectId);
    const { name } = yield* requireApp(projectId, partId);
    const id = crypto.randomUUID();
    const now = new Date();

    yield* commit(sql`${authorized} AND ${activeAppPart(projectId, partId)}`, [
      ...insertDraft(
        db,
        { id, projectId, ownerId: actor.id, agentId: agent.id, now },
        [
          {
            kind: 'edits',
            resourceId: partId,
            revision: 1,
            document: JSON.stringify({ name }),
          },
        ],
      ),
      audit('app_draft.edits_started'),
    ]);

    return {
      draftId: id,
      reviewAt: `${origin}/projects/${projectId}/drafts/${id}`,
      expiresAt: draftExpiry(now).toISOString(),
    };
  });

  /** What the draft changes, and the app's site with all of it. */
  const reviewEdits = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { project } = yield* scope(projectId);
    const {
      draft,
      name,
      saved,
      components,
      variables,
      collections,
      savedCollections,
      items,
      removals,
      settings,
      pages,
      drafted,
      version,
    } = yield* open(projectId, draftId);
    const { app } = draft;
    const after = withChanges(saved, pages, removals);
    const joined = joinedComponents(components, drafted.components, removals);
    const reading = {
      components: joined,
      variables: joinedVariables(variables, drafted.variables, removals),
      collections,
    };
    const itemValues = items.items.map((item) => {
      const { fields, before: collection } = items.collections.find(
        ({ id }) => id === item.collectionId,
      )!;
      const { before } = item;

      return {
        fields,
        values: item.values,
        // What sites show of it now, if they do. One that is only taken off
        // them keeps what people wrote since.
        saved: before
          ? convertedValues(
              fields,
              knownFields(collection),
              JSON.parse(
                (item.hidesOnly ? null : before.published) ?? before.draft,
              ),
            )
          : {},
      };
    });
    const names = yield* readNames(projectId, draftId, [
      ...itemValues,
      ...itemValues.map(({ fields, saved: values }) => ({ fields, values })),
    ]).pipe(Effect.provideService(Database, database));
    const changed = drafted.components.filter(isChange);

    function isRemoved(itemId: string) {
      return removals.some(({ id }) => id === itemId);
    }

    const editedCollections = yield* Effect.forEach(
      drafted.collections.filter(isChange),
      (item) => {
        const before = savedCollections.find(({ id }) => id === item.id)!;

        return collectionsService
          .fieldEffects(before, item.fields)
          .pipe(Effect.map((effects) => ({ item, before, effects })));
      },
    );
    const { files, fileOf } = yield* draw(
      project,
      app.id,
      [...after, ...changed.map((item) => componentPage(item, after))],
      drafted,
    );

    return {
      appId: app.id,
      name,
      agent: findApprovedAgent(app.agentId)?.name ?? app.agentId,
      updatedAt: draftChangedAt(app.expiresAt).getTime(),
      version,
      files,
      pages: pages.map((page) => {
        const before = saved.find(({ id }) => id === page.id);

        return {
          id: page.id,
          name: page.name,
          /** What shows it, unless it is made for items and there are none. */
          file: fileOf(page.id),
          address: pageAddressSlug(page.slug ?? ''),
          title: page.title,
          description: page.description,
          before: before && {
            name: before.name,
            address: pageRoleOf(before.slug)
              ? ''
              : pageAddressSlug(before.slug ?? ''),
            title: before.title ?? '',
            description: before.description ?? '',
            /** Saved again since the agent started from it. */
            changedSince: before.revision !== page.base,
          },
          elements: before && pageChanges(before.document, page.document),
        };
      }),
      components: changed.map((item) => {
        const before = components.find(({ id }) => id === item.id)!;

        return {
          id: item.id,
          name: item.name,
          /** Where the site shows it by itself, only for this review. */
          file: fileOf(item.id),
          before: {
            name: before.name,
            changedSince: componentVersion(before) !== item.base,
          },
          elements: componentChanges(before, item),
          /** The pages of the app that show it, also inside others. */
          usedOn: pagesWith(item.id, after, joined),
          elsewhere: before.scope.apps.some((id) => id !== app.id),
        };
      }),
      variables: drafted.variables.filter(isChange).map((item) => {
        const before = variables.find(({ id }) => id === item.id)!;
        const { apps, pages: offered, project: everywhere } = before.scope;
        const shownOn = pagesOfVariable(item.id, after, joined);
        const versions = [
          { variable: item, collections },
          { variable: before, collections: savedCollections },
        ] as const;

        return {
          id: item.id,
          name: item.name,
          /** The first page that shows it, since it is nothing by itself. */
          file: shownOn.map(({ id }) => fileOf(id)).find(Boolean),
          source: sourceText(item, collections),
          before: {
            name: before.name,
            source: sourceText(before, savedCollections),
            changedSince: variableVersion(before) !== item.base,
          },
          columns: {
            added: ownColumns(versions),
            removed: ownColumns([versions[1], versions[0]]),
          },
          usedOn: shownOn.map((page) => page.name),
          elsewhere:
            everywhere ||
            apps.some((id) => id !== app.id) ||
            offered.some((id) => !saved.some((page) => page.id === id)),
        };
      }),
      collections: editedCollections.map(({ item, before, effects }) => {
        const shownOn = pagesOfCollection(item.id, after, reading);

        return {
          id: item.id,
          name: item.name,
          address: item.slug,
          /** The first page that shows its items. */
          file: shownOn.map(({ id }) => fileOf(id)).find(Boolean),
          before: {
            name: before.name,
            address: before.slug,
            changedSince: before.revision !== item.base,
          },
          fields: fieldEdits(before.fields, item.fields),
          /** The names of all fields, if they are in another order. */
          order: isReordered(before.fields, item.fields)
            ? item.fields.map(({ name: field }) => field)
            : undefined,
          /**
           * The live values that no longer fit, which become empty, and the
           * draft's items that fill them in again once they are accepted too.
           * Those of items that the draft deletes come apart, as they only
           * count while the deletion is left out.
           */
          emptied: effects.changes.flatMap(({ fieldId, name: field, lost }) => {
            return lost.length > 0
              ? [
                  {
                    fieldId,
                    name: field,
                    lost: lost.length,
                    filledBy: fillingIn(
                      lost.map(({ id }) => id),
                      fieldId,
                      items.items,
                    ),
                    examples: someExamples(
                      lost.filter((item) => !isRemoved(item.id)),
                    ),
                    deleted: lost
                      .filter((item) => isRemoved(item.id))
                      .map((item) => ({
                        id: item.id,
                        examples: someExamples([item]),
                      })),
                  },
                ]
              : [];
          }),
          /** How many live items lack what they need now, in the same way. */
          missing: effects.required.flatMap(
            ({ fieldId, name: field, itemIds }) =>
              itemIds.length > 0
                ? [
                    {
                      fieldId,
                      name: field,
                      items: itemIds.length,
                      filledBy: fillingIn(itemIds, fieldId, items.items),
                      deletedBy: itemIds.filter(isRemoved),
                    },
                  ]
                : [],
          ),
          usedOn: shownOn.map(({ name: page }) => page),
        };
      }),
      /** What the collections that fields point at are called. */
      collectionNames: Object.fromEntries(
        [...savedCollections, ...collections].map(
          ({ id, name: collection }) => [id, collection],
        ),
      ),
      items: items.items.map((item, index) => {
        const { id, collectionId, slug, published, before } = item;
        const { fields, values, saved: savedValues } = itemValues[index]!;
        const shownOn = pagesOfCollection(collectionId, after, reading);

        return {
          id,
          name: itemName(fields, item),
          collection: collections.find((one) => one.id === collectionId)!.name,
          /** The first page that shows it, unless no site does. */
          file: published
            ? itemFile(shownOn, collectionId, slug, fileOf)
            : undefined,
          address: slug,
          published,
          before: before && {
            address: before.slug,
            published: before.published !== null,
            changedSince: before.revision !== item.base,
          },
          fields: fieldChanges(fields, savedValues, values, names),
          usedOn: shownOn.map(({ name: page }) => page),
        };
      }),
      removed: removals.map(
        ({ id, kind, name: gone, address, items: count, changedSince }) => ({
          id,
          kind,
          name: gone,
          address,
          /** Nothing of it is left to look at. */
          file: undefined,
          /** How many live items go with a collection. */
          items: count,
          before: { changedSince },
        }),
      ),
      rename: settings.name && {
        id: settings.name.id,
        name: settingNames.name,
        /** The app itself shows nothing of these two. */
        file: undefined,
        before: { name: settings.name.before },
        after: settings.name.name,
      },
      redirects: settings.redirects && {
        id: settings.redirects.id,
        name: settingNames.redirects,
        file: undefined,
        before: {},
        changes: redirectEdits(settings.redirects),
      },
      added: {
        components: drafted.components
          .filter((item) => !isChange(item))
          .map((item) => item.name),
        collections: drafted.collections
          .filter((item) => !isChange(item))
          .map((item) => item.name),
        variables: drafted.variables
          .filter((item) => !isChange(item))
          .map((item) => item.name),
        images: draft.images.map((item) => item.name),
      },
    };
  });

  /** The app's site as it is without the draft, to compare with. */
  const previewSaved = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { project } = yield* scope(projectId);
    const {
      draft,
      saved,
      components,
      variables,
      savedCollections,
      items,
      removals,
    } = yield* open(projectId, draftId);
    const reading = { components, variables, collections: savedCollections };

    function inDraft({ id }: { id: string }) {
      return draft.changes.some((change) => change.id === id);
    }

    const changed = components.filter(inDraft);
    const removedItems = yield* draftItems.readSaved(
      projectId,
      removals.flatMap(({ kind, id }) => (kind === 'item' ? [id] : [])),
    );
    const { files, fileOf } = yield* draw(project, draft.app.id, [
      ...saved,
      ...changed.map((item) => componentPage(item, saved)),
    ]);

    return {
      files,
      pages: [
        ...[...saved, ...changed].map(({ id }) => ({ id, file: fileOf(id) })),
        ...variables.filter(inDraft).map(({ id }) => ({
          id,
          file: pagesOfVariable(id, saved, components)
            .map((page) => fileOf(page.id))
            .find(Boolean),
        })),
        ...savedCollections.filter(inDraft).map(({ id }) => ({
          id,
          file: pagesOfCollection(id, saved, reading)
            .map((page) => fileOf(page.id))
            .find(Boolean),
        })),
        ...[
          ...items.items,
          ...removedItems.map((before) => ({ ...before, before })),
        ].map(({ id, collectionId, before }) => ({
          id,
          file: before?.published
            ? itemFile(
                pagesOfCollection(collectionId, saved, reading),
                collectionId,
                before.slug,
                fileOf,
              )
            : undefined,
        })),
      ],
    };
  });

  /**
   * Saves what is chosen of the changes in a draft, with everything new that
   * the draft has for them to use. The others stay in the draft.
   */
  const acceptEdits = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    version: string,
    ids: readonly string[],
  ) {
    yield* store.requirePerson;
    const { actor, audit, authorized } = yield* scope(projectId);
    const {
      draft,
      saved,
      componentsRevision,
      variables,
      variablesRevision,
      savedCollections,
      items,
      removals,
      settings,
      states,
      pages,
      drafted: contained,
      version: current,
    } = yield* open(projectId, draftId);
    const partId = draft.app.id;
    const changed = [
      ...[
        ...contained.components,
        ...contained.variables,
        ...contained.collections,
      ].filter(isChange),
      ...items.items,
      ...removals,
      ...[settings.name, settings.redirects].flatMap((item) => item ?? []),
    ];

    function isChosen({ id }: { id: string }) {
      return ids.includes(id);
    }

    const chosen = pages.filter(isChosen);
    const left = [...pages, ...changed].filter((item) => !isChosen(item));
    const count = pages.length + changed.length - left.length;

    if (
      current !== version ||
      count !== new Set(ids).size ||
      (count === 0 && left.length > 0)
    ) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    function isAccepted(
      item: DraftComponent | DraftVariable | DraftCollection,
    ) {
      return !isChange(item) || isChosen(item);
    }

    const leftIds = left.map(({ id }) => id);
    const leftPages = pages.filter((page) => !isChosen(page));
    const chosenRemovals = removals.filter(isChosen);
    const drafted = {
      ...contained,
      components: contained.components.filter(isAccepted),
      variables: contained.variables.filter(isAccepted),
      collections: contained.collections.filter(isAccepted),
      removed: chosenRemovals,
      items: { ...items, items: items.items.filter(isChosen) },
      left: leftIds,
    };
    const leftOut = pages.filter((page) => !isChange(page) && !isChosen(page));
    yield* requireLinks(
      [...chosen, ...drafted.components.map(asPage)],
      leftOut,
    );
    yield* requireItemLinks(draftId, leftOut, leftIds);
    yield* requireItems(items, drafted.items);
    const unused = yield* draftRemovals.requireUnused(projectId, {
      appId: draft.app.id,
      pages: chosen,
      drafted,
      left: leftIds,
    });
    const project = { variables, collections: savedCollections };
    yield* requireCollections(project, contained, drafted);
    yield* requireVariables(projectId, project, contained, drafted, chosen);
    const after = withChanges(saved, chosen, chosenRemovals);
    const ordinary = after.filter(({ slug }) => !pageRoleOf(slug));
    const slugs = after.flatMap(({ slug }) => (slug ? [slug] : []));

    if (new Set(slugs).size < slugs.length) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    if (ordinary.length === 0) {
      return yield* Effect.fail(new AppDraftError({ reason: 'last' }));
    }

    const now = new Date();
    const renaming =
      settings.name && isChosen(settings.name)
        ? yield* draftName.acceptance(projectId, partId, settings.name, now)
        : undefined;
    const redirecting =
      settings.redirects && isChosen(settings.redirects)
        ? settings.redirects
        : undefined;

    if (redirecting) {
      const collections = joinedCollections(
        savedCollections,
        drafted.collections,
        chosenRemovals,
      );
      const addresses = addressedPages(after, partId, collections).map(
        ({ assigned }) => assigned,
      );
      const others = leftPages.filter(
        ({ id }) => !after.some((page) => page.id === id),
      );

      yield* requireTargets(
        redirecting.redirects,
        [
          // Changed pages that are left out keep the address they have.
          ...leftPages.flatMap(({ name, slug }) =>
            slug ? [{ name, assigned: slug }] : [],
          ),
          ...addressedPages(
            [...after, ...others],
            partId,
            joinedCollections(savedCollections, contained.collections),
          ).slice(after.length),
        ],
        addresses,
      );
      const live = yield* draftRedirects.readLive(partId);

      if (live) {
        yield* requireLive(redirecting, addresses, live);
      }

      yield* requireRedirects(
        joinedRedirects(redirecting.before, redirecting),
        addresses,
      );
    }

    const contents = yield* appDrafts.acceptance(
      projectId,
      draft,
      drafted,
      chosen.map((page) => ({
        ...page,
        previous: saved.find(({ id }) => id === page.id)?.document,
      })),
      ordinary,
      { now, actorId: actor.id },
    );
    const deletion = draftRemovals.acceptance(projectId, chosenRemovals, now);
    const accepted = {
      draftId,
      projectId,
      partId,
      actorId: actor.id,
      now,
      pageIds: chosen.map(({ id }) => id),
    };
    const revisions = JSON.stringify(
      saved.map(({ id, revision, slug }) => ({ id, revision, slug })),
    );
    const savedUnchanged = sql`(SELECT count(*) FROM project_pages WHERE application_id = ${projectId} AND part_id = ${partId} AND deleted_at IS NULL) = ${saved.length} AND NOT EXISTS (SELECT 1 FROM json_each(${revisions}) seen WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = json_extract(seen.value, '$.id') AND revision = json_extract(seen.value, '$.revision') AND slug IS json_extract(seen.value, '$.slug') AND deleted_at IS NULL))`;
    // The version covers them as they were read first, and no later save.
    const componentsUnchanged = sql`coalesce((SELECT revision FROM project_components WHERE application_id = ${projectId}), 0) = ${componentsRevision}`;
    const variablesUnchanged = sql`coalesce((SELECT revision FROM project_variables WHERE application_id = ${projectId}), 0) = ${variablesRevision}`;
    const kept = JSON.stringify(leftIds);

    yield* commit(
      sql`${authorized} AND ${activeAppPart(projectId, partId)} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${savedUnchanged} AND ${componentsUnchanged} AND ${variablesUnchanged} AND ${contents.guard} AND ${unused} AND ${itemsUnchanged(states)} AND ${deletion.guard} AND ${renaming?.guard ?? sql`TRUE`} AND ${redirecting ? draftRedirects.siteUnchanged(partId, redirecting.before) : sql`TRUE`}`,
      [
        audit('app_draft.edits_accepted'),
        // Before the pages, so that new ones can take the addresses.
        ...deletion.statements,
        ...changePages(
          db,
          {
            ...accepted,
            pageIds: chosen.flatMap(({ id, base }) => (base ? [id] : [])),
          },
          chosen.flatMap(({ id, slug }) =>
            saved.some((page) => page.id === id && page.slug === slug)
              ? [id]
              : [],
          ),
        ),
        addPages(db, {
          ...accepted,
          pageIds: chosen.flatMap(({ id, base }) => (base ? [] : [id])),
        }),
        addRevisions(db, accepted),
        ...contents.statements,
        ...(renaming?.statements ?? []),
        ...draftRedirects.acceptance(draftId, partId, redirecting, now),
        countChange(db, draftId),
        left.length > 0
          ? db
              .delete(draftChanges)
              .where(
                and(
                  eq(draftChanges.draftId, draftId),
                  ne(draftChanges.kind, 'edits'),
                  sql`${draftChanges.resourceId} NOT IN (SELECT value FROM json_each(${kept}))`,
                ),
              )
          : db.delete(drafts).where(eq(drafts.id, draftId)),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on a change that
        // was saved since.
        () => Effect.fail(new AppDraftError({ reason: 'changed' })),
      ),
    );
    yield* draftRemovals.deleteFiles(chosenRemovals);

    return {
      appId: partId,
      left: left.length,
      /** Whether the site shows any of it, or it is about the app itself. */
      isDrawn: count > (renaming ? 1 : 0) + (redirecting ? 1 : 0),
      /** Whose items changed, which sites show as they are now. */
      collectionIds: [
        ...new Set([
          ...drafted.collections.filter(isChange).map(({ id }) => id),
          ...drafted.items.items.map((item) => item.collectionId),
          ...chosenRemovals.flatMap(({ collectionId }) => collectionId ?? []),
        ]),
      ],
    };
  });

  return { startEdits, reviewEdits, previewSaved, acceptEdits };
});

export class AppEdits extends Context.Service<AppEdits>()(
  '@texivora/backend/AppEdits',
  { make: makeAppEdits },
) {
  static layer = Layer.effect(AppEdits, AppEdits.make);
}
