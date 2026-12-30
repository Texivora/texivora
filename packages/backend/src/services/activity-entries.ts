import { projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  activityReaders,
  type CollectionField,
  type CollectionFields,
  type Component,
  collectionFields,
  componentChanges,
  type ItemValues,
  type PageChanges,
  type ProjectAction,
  type ProjectTheme,
  pageAddressSlug,
  pageChanges,
  type SiteRedirect,
  type Variable,
  withoutHidden,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import {
  type ThemeChange,
  themeChanges,
} from '@texivora/theme-import/proposal';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Activity, type ActivityEntry, readUnseen } from './activity';
import {
  appAt,
  type EntryVersions,
  entryVersions,
  type PageVersion,
  type Versions,
} from './activity-versions';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { DraftActions, draftedAction } from './draft-actions';
import { fieldEdits, joinedCollections } from './draft-collection-changes';
import { componentPage } from './draft-components';
import { fieldChanges, readNames } from './draft-item-changes';
import { draftedItem, itemName } from './draft-items';
import { withoutRemoved } from './draft-overlay';
import { draftedRedirects, redirectEdits } from './draft-redirects';
import { draftedRemoval } from './draft-store';
import { pagesOfVariable, sourceText } from './draft-variables';
import { drawnApp } from './drawn-app';
import { DrawnSites, homeOf } from './drawn-sites';
import { IncludedServers } from './included-servers';
import { parseInput } from './input';
import { changedSettings } from './page-settings';
import { savedComponents } from './saved-components';
import { SitePages } from './site-pages';
import { Variables } from './variables';

/** One value of what changed, as a person reads it. */
type Detail = { label: string; before: string; after: string };

/** One thing that an entry changed. */
export type ActivityChange = {
  id: string;
  kind:
    | 'page'
    | 'component'
    | 'variable'
    | 'collection'
    | 'item'
    | 'redirects'
    | 'name'
    | 'theme'
    | 'image'
    | 'action';
  /** What it is called now, or was called. */
  name: string;
  change: 'added' | 'changed' | 'removed';
  details: Detail[];
  /** What differs inside a page or a component. */
  elements?: PageChanges | undefined;
  /** What differs between the fields of a collection. */
  fields?: ReturnType<typeof fieldEdits> | undefined;
  theme?: ThemeChange[] | undefined;
};
type Other = EntryVersions['others'][number];
type Seeing = Effect.Success<ReturnType<typeof readUnseen>> & {
  /** Whether they can read pages, and not only know of them. */
  canRead: boolean;
};

const keptCollection = z.object({
  name: z.string(),
  slug: z.string(),
  fields: collectionFields,
});
const keptItem = z.object({
  collectionId: z.string(),
  slug: z.string(),
  values: z.record(z.string(), z.unknown()),
  published: z.boolean(),
});
const keptName = z.object({ name: z.string() });
const keptRedirects = z.array(
  z.object({ source: z.string(), target: z.string() }),
);

/**
 * What can be recovered, and what someone has to be able to do for it. The
 * other kinds keep no versions.
 */
const recoveredBy = {
  page: 'editor.editPages',
  component: 'editor.editComponents',
  variable: 'editor.editData',
  theme: 'theme.edit',
} as const satisfies Partial<Record<ActivityChange['kind'], ProjectAction>>;

/** What a kept draft deleted, which was checked when it was drafted. */
function removedKind(document: unknown) {
  return draftedRemoval.parse(document).kind;
}

function changeOf({ before, after }: Versions<unknown>) {
  if (!before) {
    return 'added';
  }

  return after ? 'changed' : 'removed';
}

/** A value before and after, unless it is the same. */
function detail(label: string, before: string, after: string): Detail[] {
  return before === after ? [] : [{ label, before, after }];
}

/**
 * The address of a page, if a draft gave it another one. Without one, a page
 * gets its address from its name when it is published.
 */
function addressChanged(before: PageVersion, after: PageVersion) {
  return after.slug !== undefined && before.slug !== undefined
    ? detail(
        'Address',
        pageAddressSlug(before.slug ?? ''),
        pageAddressSlug(after.slug ?? ''),
      )
    : [];
}

/** The things of one kind that differ, by their IDs. */
export function differing<Item extends { id: string }>({
  before,
  after,
}: Versions<readonly Item[]>) {
  const old = before ?? [];
  const current = after ?? [];

  return [
    ...current.map((item) => ({
      id: item.id,
      before: old.find(({ id }) => id === item.id) ?? null,
      after: item as Item | null,
    })),
    ...withoutRemoved(old, current).map((item) => ({
      id: item.id,
      before: item as Item | null,
      after: null,
    })),
  ].filter(
    (item) => JSON.stringify(item.before) !== JSON.stringify(item.after),
  );
}

function pagesChanged(
  { pages }: EntryVersions,
  { hidden: { pages: hidden, elementsOf }, kinds, canRead }: Seeing,
) {
  if (kinds.includes('page')) {
    return [];
  }

  return [...pages]
    .filter(([id]) => !hidden.includes(id))
    .map(([id, versions]): ActivityChange => {
      const { before, after } = versions;
      const seen = (page: NonNullable<typeof before>) =>
        withoutHidden(page.document, elementsOf(id));

      return {
        id,
        kind: 'page',
        name: (after ?? before)?.name ?? '',
        change: changeOf(versions),
        ...(canRead && before && after
          ? {
              details: [
                ...detail('Name', before.name, after.name),
                ...addressChanged(before, after),
                ...changedSettings(before.document, after.document),
              ],
              elements: pageChanges(seen(before), seen(after)),
            }
          : { details: [] }),
      };
    });
}

function componentsChanged(versions: Versions<Component[]>) {
  return differing(versions).map(
    ({ id, before, after }): ActivityChange => ({
      id,
      kind: 'component',
      name: (after ?? before)!.name,
      change: changeOf({ before, after }),
      ...(before && after
        ? {
            details: detail('Name', before.name, after.name),
            elements: componentChanges(before, after),
          }
        : { details: [] }),
    }),
  );
}

function variablesChanged(
  versions: Versions<Variable[]>,
  collections: readonly QueryCollection[],
) {
  const source = (item: Variable | null) =>
    item ? sourceText(item, collections) : '';

  return differing(versions).map(
    ({ id, before, after }): ActivityChange => ({
      id,
      kind: 'variable',
      name: (after ?? before)!.name,
      change: changeOf({ before, after }),
      details: [
        ...(before && after ? detail('Name', before.name, after.name) : []),
        ...detail('Reads', source(before), source(after)),
      ],
    }),
  );
}

/** The changes to a theme, also those that only people can make. */
function themeChanged({
  before,
  after,
}: Versions<ProjectTheme>): ActivityChange[] {
  if (!before || !after) {
    return [];
  }

  const names = (['colors', 'spacing', 'radii', 'textStyles'] as const).flatMap(
    (kind) =>
      differing<{ id: string; name: string }>({
        before: before[kind],
        after: after[kind],
      }),
  );

  return [
    {
      id: 'theme',
      kind: 'theme',
      name: 'Theme',
      change: 'changed',
      details: names.flatMap(({ before: old, after: current }) =>
        old && old.name !== current?.name
          ? [
              {
                label: current ? 'Renamed' : 'Deleted',
                before: old.name,
                after: current?.name ?? '',
              },
            ]
          : [],
      ),
      theme: themeChanges({ proposed: after, saved: before }),
    },
  ];
}

/**
 * What an entry of the activity changed, and how things looked before and
 * after it. It reads what was saved then, so it can show what is gone since.
 */
const makeActivityEntries = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const drawing = Context.make(DrawnSites, yield* DrawnSites).pipe(
    Context.add(SitePages, yield* SitePages),
  );
  const { db, query } = database;
  const applications = yield* Applications;
  const activity = yield* Activity;
  const draftActions = yield* DraftActions;
  const servers = yield* IncludedServers;
  const variablesService = yield* Variables;

  /** An entry that someone sees in the activity, with what it changed. */
  const read = Effect.fnUntraced(function* (
    projectId: string,
    key: string,
    from: number | undefined,
  ) {
    const project = yield* applications.requireApplication(
      projectId,
      activityReaders,
    );
    const entry = yield* activity.find(projectId, key);
    const versions = yield* entryVersions(projectId, entry, from).pipe(
      Effect.provide(reads),
    );

    // Not everything in the activity has something to look at.
    return versions
      ? {
          project,
          entry,
          versions,
          seeing: {
            ...(yield* readUnseen(projectId).pipe(Effect.provide(reads))),
            canRead: yield* checkpoint.allows(projectId, 'editor.editPages'),
          } satisfies Seeing,
          recoverable: yield* recoverableKinds(projectId, entry),
        }
      : yield* Effect.fail(new AccessDeniedError(undefined));
  });

  /** The kinds that the actor can recover from an entry. */
  const recoverableKinds = Effect.fnUntraced(function* (
    projectId: string,
    entry: ActivityEntry,
  ) {
    // What was discarded never was the project's.
    if (entry.kind === 'draft' && entry.outcome === 'discarded') {
      return [];
    }

    const kinds = yield* Effect.filter(
      Object.entries(recoveredBy),
      ([, needed]) => checkpoint.allows(projectId, needed),
    );

    return kinds.map(([kind]) => kind);
  });

  const itemChanged = Effect.fnUntraced(function* (
    projectId: string,
    { id, document, before: stored }: Other,
    collections: readonly QueryCollection[],
  ) {
    const after = yield* parseInput(draftedItem, document);
    const before = stored ? yield* parseInput(keptItem, stored) : null;
    const collection = collections.find(
      (item) => item.id === after.collectionId,
    );
    const fields = (collection?.fields ?? []) as CollectionFields;
    // One that was only taken off sites kept what it had.
    const [old, current] = [
      before?.values ?? {},
      (after.hidesOnly ? before?.values : undefined) ?? after.values,
    ] as [ItemValues, ItemValues];
    const names = yield* readNames(projectId, '', [
      { fields, values: old },
      { fields, values: current },
    ]).pipe(Effect.provide(reads));

    return {
      id,
      kind: 'item',
      name: itemName(fields, { slug: after.slug, values: current }),
      change: before ? 'changed' : 'added',
      details: [
        ...(collection
          ? [{ label: 'Item of', before: '', after: collection.name }]
          : []),
        ...(before ? detail('Address', before.slug, after.slug) : []),
        ...detail(
          'On sites',
          (before && (before.published ? 'Yes' : 'No')) || '',
          after.published ? 'Yes' : 'No',
        ),
        ...fieldChanges(fields, old, current, names).map(
          ({ name, before: was, after: is }) => ({
            label: name,
            before: was,
            after: is,
          }),
        ),
      ],
    } satisfies ActivityChange;
  });

  /** What a draft changed that has no versions of its own. */
  const describeOther = Effect.fnUntraced(function* (
    projectId: string,
    other: Other,
    collections: readonly QueryCollection[],
  ) {
    const { kind, id, name, document, before: stored } = other;
    const base = { id, name: name ?? '', details: [] };

    switch (kind) {
      case 'collection': {
        const after = yield* parseInput(keptCollection, document);
        const before = stored
          ? yield* parseInput(keptCollection, stored)
          : null;

        return [
          {
            ...base,
            kind,
            change: before ? 'changed' : 'added',
            details: before
              ? [
                  ...detail('Name', before.name, after.name),
                  ...detail('Address', before.slug, after.slug),
                ]
              : [],
            fields: fieldEdits(
              (before?.fields ?? []) as CollectionField[],
              after.fields as CollectionField[],
            ),
          },
        ] satisfies ActivityChange[];
      }

      case 'item':
        return [yield* itemChanged(projectId, other, collections)];

      case 'name': {
        const after = yield* parseInput(keptName, document);
        const before = stored ? yield* parseInput(keptName, stored) : null;

        return [
          {
            ...base,
            kind,
            name: 'Name of the app',
            change: 'changed',
            details: detail('Name', before?.name ?? '', after.name),
          },
        ] satisfies ActivityChange[];
      }

      case 'redirects': {
        const { redirects, removed = [] } = yield* parseInput(
          draftedRedirects,
          document,
        );
        const before: SiteRedirect[] = stored
          ? yield* parseInput(keptRedirects, stored)
          : [];

        return [
          {
            ...base,
            kind,
            name: 'Redirects',
            change: 'changed',
            details: redirectEdits({ redirects, removed, before }).map(
              ({ source, target, before: old }) => ({
                label: source,
                before: old ?? '',
                after: target ?? '',
              }),
            ),
          },
        ] satisfies ActivityChange[];
      }

      case 'image':
        return [{ ...base, kind, change: 'added' }] satisfies ActivityChange[];

      case 'removal': {
        return [
          { ...base, kind: removedKind(document), change: 'removed' },
        ] satisfies ActivityChange[];
      }

      case 'action': {
        const action = yield* parseInput(draftedAction, document);
        const server = servers.find((item) => item.id === action.pluginId);
        // Only who can do it knows what it was given.
        const canDo =
          server !== undefined &&
          (yield* checkpoint.allows(
            projectId,
            `${server.name}.${action.action}`,
          ));

        return (yield* draftActions.describe(
          projectId,
          [],
          [{ ...action, id, revision: 0, writes: action.seen }],
        )).map(({ name: done, plugin, values }) => ({
          ...base,
          kind,
          name: done,
          change: 'changed',
          details: [
            { label: 'Plugin', before: '', after: plugin },
            ...(canDo ? values : []).map(({ label, value }) => ({
              label,
              before: '',
              after: value,
            })),
          ],
        })) satisfies ActivityChange[];
      }

      default:
        return [];
    }
  });

  /** Says what an entry changed, one thing after the other. */
  const open = Effect.fnUntraced(function* (
    projectId: string,
    key: string,
    from?: number,
  ) {
    const { entry, versions, seeing, recoverable } = yield* read(
      projectId,
      key,
      from,
    );
    const { components, variables, theme } = versions;
    const others = versions.others.filter(
      ({ kind, document }) =>
        !seeing.kinds.includes(
          kind === 'removal' ? removedKind(document) : kind,
        ),
    );
    const collections =
      variables || others.length > 0
        ? joinedCollections(
            (yield* variablesService.backendCollections(projectId)).saved,
            versions.collections,
          )
        : [];
    const described = yield* Effect.forEach(others, (other) =>
      describeOther(projectId, other, collections),
    );
    const changes: ActivityChange[] = [
      ...pagesChanged(versions, seeing),
      ...(components ? componentsChanged(components) : []),
      ...(variables ? variablesChanged(variables, collections) : []),
      ...(theme ? themeChanged(theme) : []),
      ...described.flat(),
    ];

    return {
      entry,
      changes,
      /** Whether `draw` has something for them. */
      isDrawn: seeing.canRead,
      /** The kinds of them that the person can recover. */
      recoverable,
    };
  });

  /**
   * The web app that shows best what changed: the one it is about, or else one
   * with a page that uses it.
   */
  const chooseApp = Effect.fnUntraced(function* (
    projectId: string,
    entry: ActivityEntry,
    { partId, components, variables }: EntryVersions,
  ) {
    // The project never got it, but the draft has all of its pages.
    if (
      entry.kind === 'draft' &&
      entry.draft === 'app' &&
      entry.outcome === 'discarded'
    ) {
      return partId;
    }

    const changed = JSON.stringify(
      [
        ...(components ? differing(components) : []),
        ...(variables ? differing(variables) : []),
      ].map(({ id }) => id),
    );
    const [app] = yield* query(() =>
      db
        .select({ id: projectParts.id })
        .from(projectParts)
        .where(
          and(
            eq(projectParts.applicationId, projectId),
            eq(projectParts.kind, 'web'),
            partId === undefined
              ? sql`${projectParts.archivedAt} IS NULL`
              : eq(projectParts.id, partId),
          ),
        )
        .orderBy(
          desc(
            sql`EXISTS (SELECT 1 FROM project_pages page JOIN page_revisions own ON own.page_id = page.id AND own.revision = page.revision JOIN json_each(${changed}) used ON instr(own.document, used.value) > 0 WHERE page.application_id = ${projectId} AND page.deleted_at IS NULL AND coalesce(page.part_id, ${projectId}) = ${projectParts.id})`,
          ),
          asc(projectParts.createdAt),
          asc(projectParts.id),
        )
        .limit(1),
    );

    return app?.id;
  });

  /**
   * The app as it was at an entry, before or after what that changed. Items
   * keep no versions, so it has those of now.
   */
  const draw = Effect.fnUntraced(function* (
    projectId: string,
    key: string,
    version: keyof Versions<unknown>,
    from?: number,
  ) {
    const {
      project,
      entry,
      versions,
      seeing: { hidden, canRead },
    } = yield* read(projectId, key, from);

    // It shows whole pages, also what was never published of them.
    if (!canRead) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const partId = yield* chooseApp(projectId, entry, versions);
    const app =
      partId === undefined
        ? undefined
        : yield* appAt(projectId, partId, versions, version).pipe(
            Effect.provide(reads),
          );

    // The app can be of another kind, or had no page yet.
    if (partId === undefined || !app || !homeOf(app.pages, partId)) {
      return { files: [], pages: [] };
    }

    const { components, variables, theme } = app;
    const pages = app.pages.map((page) => ({
      ...page,
      hidden: hidden.pages.includes(page.id),
      document: withoutHidden(page.document, hidden.elementsOf(page.id)),
    }));
    const visible = pages.filter((page) => !page.hidden);
    const changedComponents = versions.components
      ? differing(versions.components).flatMap((item) => item[version] ?? [])
      : [];
    const changedVariables = versions.variables
      ? differing(versions.variables).flatMap((item) => item[version] ?? [])
      : [];
    const now = yield* savedNow(projectId);
    const { files, fileOf } = yield* drawnApp(
      project,
      partId,
      [
        ...pages,
        ...changedComponents.map((item) => componentPage(item, visible)),
      ],
      {
        // The images of a discarded draft are nowhere else.
        draftId:
          entry.kind === 'draft' && entry.outcome === 'discarded'
            ? entry.id
            : '',
        // Where they were offered then, which can have changed since.
        components: components.map((item) => ({ ...item, hasOwnScope: true })),
        variables: variables.map((item) => ({ ...item, hasOwnScope: true })),
        collections: version === 'after' ? versions.collections : [],
        removed: [
          ...withoutRemoved(now.components, components),
          ...withoutRemoved(now.variables, variables),
        ],
        theme,
      },
    ).pipe(Effect.provide(drawing));

    return {
      files,
      pages: [
        ...[...visible, ...changedComponents].map(({ id }) => ({
          id,
          file: fileOf(id),
        })),
        ...changedVariables.map(({ id }) => ({
          id,
          file: pagesOfVariable(id, visible, components)
            .map((page) => fileOf(page.id))
            .find(Boolean),
        })),
        { id: 'theme', file: fileOf(homeOf(visible, partId) ?? '') },
      ],
    };
  });

  /** What the project has now, which is drawn unless something says not to. */
  const savedNow = Effect.fnUntraced(function* (projectId: string) {
    const {
      components: { components },
    } = yield* savedComponents(projectId).pipe(Effect.provide(reads));
    const {
      variables: { variables },
    } = yield* variablesService.currentVariables(projectId);

    return { components, variables };
  });

  return { read, open, draw };
});

export class ActivityEntries extends Context.Service<ActivityEntries>()(
  '@texivora/backend/ActivityEntries',
  { make: makeActivityEntries },
) {
  static layer = Layer.effect(ActivityEntries, ActivityEntries.make);
}
