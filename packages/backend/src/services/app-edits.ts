import { draftChanges, drafts, projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  type CollectionFields,
  type Component,
  changedFields,
  componentChanges,
  hasPageAt,
  itemPageAddress,
  itemReferences,
  keepsHidden,
  loopingRedirect,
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
  withoutHidden,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, eq, ne, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { findApprovedAgent } from '../agents/approved';
import { variableSource } from '../agents/outline';
import { Config } from '../config/config';
import { type Applying, readAgentAccess } from './agent-access';
import { AppDrafts, asPage, settingNames } from './app-drafts';
import { Checkpoint } from './checkpoint';
import { closeDraft } from './closed-drafts';
import { Collections, type SavedCollection, someExamples } from './collections';
import { Database } from './database';
import { DraftActions, type DraftedAction, isOutdated } from './draft-actions';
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
  savedSince,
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
import { readHidden } from './hidden-content';
import { changedSettings } from './page-settings';
import { activeAppPart } from './parts';
import { savedComponents } from './saved-components';
import { appPages } from './saved-pages';
import { pageFiles, SitePages, shownImages, siteFiles } from './site-pages';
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
  name:
    | {
        id: string;
        name: string;
        /** What the app was called when the agent named it. */
        base: string | number | null;
        before: string;
      }
    | undefined;
  redirects:
    | {
        id: string;
        redirects: readonly SiteRedirect[];
        removed: readonly string[];
        before: readonly SiteRedirect[];
      }
    | undefined;
};

/** What an open draft changes beside the pages of its app. */
type OpenedChanges = {
  drafted: Pick<DraftContents, 'components' | 'variables' | 'collections'>;
  items: ItemEdits;
  removals: readonly Removal[];
  settings: Settings;
  savedCollections: readonly SavedCollection[];
};

/** The same with its pages, beside all of it that the project has now. */
type OpenedDraft = OpenedChanges & {
  draft: Draft;
  pages: readonly DraftPage[];
  saved: readonly SavedPage[];
  components: readonly Component[];
  variables: readonly Variable[];
  actions: readonly DraftedAction[];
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

/** What a draft changes beside pages, each to accept or leave out. */
function changesBeside({
  drafted,
  items,
  removals,
  settings: { name, redirects },
}: OpenedChanges) {
  return [
    ...[
      ...drafted.components,
      ...drafted.variables,
      ...drafted.collections,
    ].filter(isChange),
    ...items.items.map((item) => ({
      id: item.id,
      name: itemName(
        items.collections.find(({ id }) => id === item.collectionId)!.fields,
        item,
      ),
    })),
    ...removals,
    ...(name ? [name] : []),
    ...(redirects ? [{ id: redirects.id, name: settingNames.redirects }] : []),
  ].map((change) => ({ id: change.id, name: change.name }));
}

/** What is new in a draft beside pages, which is saved with the first of it. */
function addedBeside({
  draft,
  drafted: { components, variables, collections },
}: Pick<OpenedDraft, 'draft' | 'drafted'>) {
  return [
    ...[...components, ...variables, ...collections].filter(
      (item) => !isChange(item),
    ),
    ...draft.images,
  ];
}

/** Whether saving a changed collection takes something from it or from sites. */
function takesAway(before: SavedCollection, after: DraftCollection) {
  return (
    before.slug !== after.slug ||
    before.fields.some(
      ({ id }) => !after.fields.some((field) => field.id === id),
    ) ||
    changesItems(before, [...after.fields])
  );
}

/**
 * The IDs of what was saved again since an agent started from it. A person
 * sees that in the review, and can still choose what the agent made.
 */
function outdatedChanges({
  pages,
  saved,
  components,
  variables,
  savedCollections,
  drafted,
  items,
  settings: { name },
}: OpenedDraft) {
  const versions = new Map<string, string | number>([
    ...saved.map(({ id, revision }) => [id, revision] as const),
    ...components.map((item) => [item.id, componentVersion(item)] as const),
    ...variables.map((item) => [item.id, variableVersion(item)] as const),
    ...savedCollections.map(({ id, revision }) => [id, revision] as const),
    ...items.items.flatMap(({ before }) =>
      before ? [[before.id, before.revision] as const] : [],
    ),
    ...(name ? [[name.id, name.before] as const] : []),
  ]);

  return [
    ...pages,
    ...drafted.components,
    ...drafted.variables,
    ...drafted.collections,
    ...items.items,
    ...(name ? [{ id: name.id, base: name.base ?? '' }] : []),
  ]
    .filter((item) => isChange(item) && item.base !== versions.get(item.id))
    .map(({ id }) => id);
}

/**
 * What an agent cannot save by itself, wherever it works, and why: what
 * replaces newer work, what deletes something, and what a published site
 * shows at once.
 */
function waitingChanges(opened: OpenedDraft) {
  const { drafted, items, removals, settings, savedCollections } = opened;
  const collections = drafted.collections.filter((item) => {
    const before = savedCollections.find(({ id }) => id === item.id);

    return before && takesAway(before, item);
  });
  const shown = items.items.filter(
    ({ published, before }) => published || before?.published,
  );

  return new Map([
    ...outdatedChanges(opened).map((id) => [id, savedSince] as const),
    ...opened.actions
      .filter(isOutdated)
      .map(({ id }) => [id, savedSince] as const),
    ...removals.map(({ id }) => [id, 'It deletes something.'] as const),
    ...collections.map(
      ({ id }) =>
        [id, 'It can take values or an address away from items.'] as const,
    ),
    ...[...shown, ...(settings.redirects ? [settings.redirects] : [])].map(
      ({ id }) => [id, 'A published site has it at once.'] as const,
    ),
  ]);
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

/**
 * Refuses redirects to an address that only a page left out would have. Without
 * a redirect, another one can lead there.
 */
function requireTargets(
  change: NonNullable<Settings['redirects']>,
  leftOut: readonly { name: string; assigned: string }[],
  slugs: readonly string[],
) {
  const redirects = joinedRedirects(change.before, change);

  for (const { source } of redirectEdits(change)) {
    const destination = redirectDestination(source, redirects, slugs);
    const page =
      destination === undefined || hasPageAt(slugs, destination)
        ? undefined
        : leftOut.find(
            ({ assigned }) => assigned && hasPageAt([assigned], destination),
          );

    if (page) {
      return refuse(
        `Visitors to ${source} would get to an address that ${page.name} only has in this draft. Accept ${page.name} too.`,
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
  // A page that is not live yet can be all that ends a circle.
  const circling = redirects.find(
    (item) =>
      !hasPageAt(live, item.source) &&
      loopingRedirect(redirects, live, [item]) &&
      !loopingRedirect(change.before, live, [item]),
  );

  if (circling) {
    return refuse(
      `Visitors to ${circling.source} would go around in circles until the site is published. Leave the redirects out, publish the site, and then accept them.`,
    );
  }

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
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const { db, query, commit } = database;
  const store = yield* DraftStore;
  const appDrafts = yield* AppDrafts;
  const draftData = yield* DraftData;
  const draftItems = yield* DraftItems;
  const draftRemovals = yield* DraftRemovals;
  const draftRedirects = yield* DraftRedirects;
  const draftName = yield* DraftName;
  const draftActions = yield* DraftActions;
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
      Effect.provide(reads),
    );
    // To whom a page is hidden since, it is as if someone had deleted it.
    const visible = saved.filter(({ hidden }) => !hidden);
    const { elementsOf } = yield* readHidden(projectId).pipe(
      Effect.provide(reads),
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
      {
        pages: visible,
        components,
        variables,
        collections: savedCollections,
      },
      states,
    );
    const actions = yield* draftActions.read(projectId, draftId);
    const settings: Settings = {
      name: draft.renamed && {
        id: draft.renamed.id,
        name: draft.renamed.name,
        base: draft.renamed.base,
        before: name,
      },
      redirects: yield* readRedirects(draft),
    };

    return {
      draft,
      name,
      saved,
      elementsOf,
      /** A page without the elements on it that the person can't see. */
      seen: <Page extends { id: string; document: PageDocument }>(
        page: Page,
      ) => ({
        ...page,
        document: withoutHidden(page.document, elementsOf(page.id)),
      }),
      components,
      componentsRevision,
      variables,
      variablesRevision,
      collections,
      savedCollections,
      items,
      removals,
      settings,
      actions,
      states,
      // As the app lists them, with the new ones last. Someone can delete a
      // page while an agent changes it, and that is final.
      pages: [
        ...visible.flatMap((own) =>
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
        [
          ...states,
          ...actions.map(({ id, writes }) => ({ id, state: `${writes}` })),
        ],
      ),
    };
  });

  /** An app's site as publishing these pages now would make it. */
  const draw = Effect.fnUntraced(function* (
    project: {
      id: string;
      workspaceId: string;
      name: string;
      description: string;
    },
    partId: string,
    pages: readonly UndrawnPage[],
    drafted?: DraftContents,
  ) {
    const { site, drawn: all } = yield* drawnSites.drawSite(
      project,
      partId,
      // Links to a page that the person can't see don't tell its address.
      pages.map((page) =>
        page.hidden
          ? {
              ...page,
              slug: page.document.itemsOf ? itemPageAddress(page.id) : page.id,
            }
          : page,
      ),
      drafted,
    );
    const hidden = new Set(
      pages.filter((page) => page.hidden).map(({ id }) => id),
    );
    // Others can link to a page that the person can't see, so it is left out
    // only once all are drawn.
    const drawn = all.map((page) =>
      hidden.has(page.pageId) ? { ...page, missing: true } : page,
    );
    const images = yield* sitePages.libraryImages(
      project.id,
      shownImages(drawn.filter(({ missing }) => !missing)),
      drafted?.draftId,
    );

    return {
      files: siteFiles(site, drawn, images),
      fileOf: (pageId: string, item?: string) =>
        pageFiles(site, drawn, pageId).find(
          (page) => item === undefined || page.item === item,
        )?.file,
    };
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
      access: yield* readAgentAccess(projectId).pipe(
        Effect.provideService(Database, database),
      ),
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
      seen,
      components,
      variables,
      collections,
      savedCollections,
      items,
      removals,
      settings,
      actions,
      pages,
      drafted,
      version,
    } = yield* open(projectId, draftId);
    const { app } = draft;
    const all = withChanges(saved, pages, removals).map(seen);
    const after = all.filter(({ hidden }) => !hidden);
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
    ]).pipe(Effect.provide(reads));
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
      [...all, ...changed.map((item) => componentPage(item, after))],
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
          before: before && {
            name: before.name,
            address: pageRoleOf(before.slug)
              ? ''
              : pageAddressSlug(before.slug ?? ''),
            /** Saved again since the agent started from it. */
            changedSince: before.revision !== page.base,
          },
          elements:
            before && pageChanges(seen(before).document, seen(page).document),
          settings: before
            ? changedSettings(before.document, page.document)
            : [],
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
      /** What plugins do once it is accepted, in this order. */
      actions: yield* draftActions.describe(projectId, draft, actions),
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
      seen,
      components,
      variables,
      savedCollections,
      items,
      removals,
    } = yield* open(projectId, draftId);
    const reading = { components, variables, collections: savedCollections };
    const shown = saved.map(seen);
    const visible = shown.filter(({ hidden }) => !hidden);

    function inDraft({ id }: { id: string }) {
      return draft.changes.some((change) => change.id === id);
    }

    const changed = components.filter(inDraft);
    const removedItems = yield* draftItems.readSaved(
      projectId,
      removals.flatMap(({ kind, id }) => (kind === 'item' ? [id] : [])),
    );
    const { files, fileOf } = yield* draw(project, draft.app.id, [
      ...shown,
      ...changed.map((item) => componentPage(item, visible)),
    ]);

    return {
      files,
      pages: [
        ...[...visible, ...changed].map(({ id }) => ({ id, file: fileOf(id) })),
        ...variables.filter(inDraft).map(({ id }) => ({
          id,
          file: pagesOfVariable(id, visible, components)
            .map((page) => fileOf(page.id))
            .find(Boolean),
        })),
        ...savedCollections.filter(inDraft).map(({ id }) => ({
          id,
          file: pagesOfCollection(id, visible, reading)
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
                pagesOfCollection(collectionId, visible, reading),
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
   * the draft has for them to use. The others stay in the draft. Plugins do
   * their part last, so that it can use what was saved.
   */
  const accept = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    opened: Effect.Success<ReturnType<typeof open>>,
    ids: readonly string[],
    /** What else is saved with the changes, when an agent saves them. */
    {
      applying,
      statements = [],
    }: { applying?: Applying; statements?: BatchItem<'sqlite'>[] } = {},
  ) {
    const { actor, audit, closing, authorized } = yield* scope(projectId);
    const {
      draft,
      saved,
      elementsOf,
      componentsRevision,
      variables,
      variablesRevision,
      savedCollections,
      items,
      removals,
      settings,
      actions,
      states,
      pages,
      drafted: contained,
    } = opened;
    const partId = draft.app.id;
    const changed = changesBeside(opened);

    function isChosen({ id }: { id: string }) {
      return ids.includes(id);
    }

    const chosen = pages.filter(isChosen);
    // Someone who sees all of a page can have changed the rest of it since.
    const outdated = chosen.find((page) => {
      const own = saved.find(({ id }) => id === page.id);

      return (
        own && !keepsHidden(own.document, page.document, elementsOf(page.id))
      );
    });

    if (outdated) {
      return yield* Effect.fail(
        new PageEditError({
          problem: `Something on ${outdated.name} that you can’t see changed since. Leave it out, and make the change to it again.`,
        }),
      );
    }

    const left = [...pages, ...changed].filter((item) => !isChosen(item));
    const count = pages.length + changed.length - left.length;

    const chosenActions = actions.filter(isChosen);

    if (count + chosenActions.length !== new Set(ids).size) {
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
    yield* appDrafts.requireLinks(
      draftId,
      [...chosen, ...drafted.components.map(asPage)],
      leftOut,
      leftIds,
    );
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
        redirecting,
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
      yield* requireRedirects(
        joinedRedirects(redirecting.before, redirecting),
        addresses,
      );
      const live = yield* draftRedirects.readLive(partId);

      if (live) {
        yield* requireLive(redirecting, addresses, live);
      }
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
    // They are read again to change them, which can be after another save.
    const edited = JSON.stringify(
      drafted.collections.filter(isChange).flatMap(({ id }) => {
        const before = savedCollections.find((item) => item.id === id);

        return before ? [{ id, revision: before.revision }] : [];
      }),
    );
    const collectionsUnchanged = sql`NOT EXISTS (SELECT 1 FROM json_each(${edited}) seen JOIN project_collections ON project_collections.id = seen.value ->> '$.id' WHERE project_collections.revision <> seen.value ->> '$.revision')`;
    const kept = JSON.stringify([...leftIds, ...actions.map(({ id }) => id)]);
    const isGoing = sql`${draftChanges.resourceId} NOT IN (SELECT value FROM json_each(${kept}))`;
    const closed = closing(draftId, 'accepted', now);

    yield* commit(
      sql`${authorized} AND ${applying?.allowed ?? sql`TRUE`} AND ${activeAppPart(projectId, partId)} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${savedUnchanged} AND ${componentsUnchanged} AND ${variablesUnchanged} AND ${collectionsUnchanged} AND ${contents.guard} AND ${unused} AND ${itemsUnchanged(states)} AND ${deletion.guard} AND ${renaming?.guard ?? sql`TRUE`} AND ${redirecting ? draftRedirects.siteUnchanged(partId, redirecting.before) : sql`TRUE`}`,
      [
        audit('app_draft.edits_accepted'),
        // Plugins can be all that is accepted, which `run` keeps.
        ...(count + addedBeside(opened).length > 0
          ? closeDraft(db, closed, isGoing)
          : []),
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
        left.length + actions.length > 0
          ? db
              .delete(draftChanges)
              .where(
                and(
                  eq(draftChanges.draftId, draftId),
                  ne(draftChanges.kind, 'edits'),
                  isGoing,
                ),
              )
          : db.delete(drafts).where(eq(drafts.id, draftId)),
        ...statements,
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
    const { done, failed } =
      chosenActions.length > 0
        ? yield* draftActions.run(
            projectId,
            draft,
            chosenActions,
            closed,
            applying,
          )
        : { done: [], failed: [] };

    return {
      appId: partId,
      left: left.length + actions.length - done.length,
      /** What plugins did, and what they could not do. */
      done,
      failed,
      /** Whether the site shows any of it, or it is about the app itself. */
      isDrawn:
        done.length > 0 || count > (renaming ? 1 : 0) + (redirecting ? 1 : 0),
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

  const acceptEdits = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    version: string,
    ids: readonly string[],
  ) {
    yield* store.requirePerson;
    const opened = yield* open(projectId, draftId);

    const isEmpty =
      ids.length === 0 &&
      opened.pages.length +
        changesBeside(opened).length +
        opened.actions.length >
        0;

    if (opened.version !== version || isEmpty) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    return yield* accept(projectId, draftId, opened, ids);
  });

  /**
   * Lets the agent save what it changed, where the person allows that, except
   * for what has to wait for them.
   */
  const applyEdits = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    applying: Applying,
  ) {
    const opened = yield* open(projectId, draftId);
    const waiting = waitingChanges(opened);
    const changes = [...opened.pages, ...changesBeside(opened)];
    const chosen = changes.filter(({ id }) => !waiting.has(id));
    const names = [...chosen, ...addedBeside(opened)].map(({ name }) => name);
    const actions = opened.actions.filter(({ id }) => !waiting.has(id));
    const isSaved = names.length + actions.length > 0 || waiting.size === 0;
    const { app } = opened.draft;
    let did: {
      done: string[];
      failed: { id: string; name: string; why: string }[];
    } = { done: [], failed: [] };

    if (isSaved) {
      did = yield* accept(
        projectId,
        draftId,
        opened,
        [...chosen, ...actions].map(({ id }) => id),
        {
          applying,
          statements:
            names.length > 0
              ? applying.record({
                  kind: 'edits',
                  resourceId: app.id,
                  name: app.name,
                  parts: names,
                })
              : [],
        },
      ).pipe(
        Effect.catchIf(
          (error) => error instanceof PageEditError && waiting.size > 0,
          (error) =>
            refuse(
              `Nothing was saved. Some of the draft has to wait for the person, and the rest depends on it: ${error.message}`,
            ),
        ),
      );
    }

    return {
      appId: app.id,
      saved: [...names, ...did.done],
      waiting: [
        ...[...changes, ...opened.actions].flatMap(({ id, name }) => {
          const why = waiting.get(id);

          return why ? [{ id, name, why }] : [];
        }),
        ...did.failed,
      ],
    };
  });

  return { startEdits, reviewEdits, previewSaved, acceptEdits, applyEdits };
});

export class AppEdits extends Context.Service<AppEdits>()(
  '@texivora/backend/AppEdits',
  { make: makeAppEdits },
) {
  static layer = Layer.effect(AppEdits, AppEdits.make);
}
