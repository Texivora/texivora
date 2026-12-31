import {
  closedDraftChanges,
  closedDrafts,
  componentRevisions,
  pageRevisions,
  projectPages,
  themeRevisions,
  variableRevisions,
} from '@texivora/database/schema';
import {
  type Component,
  componentsDocument,
  type PageDocument,
  type ProjectTheme,
  pageDocument,
  projectTheme,
  type Variable,
  variablesDocument,
} from '@texivora/kernel';
import { and, asc, desc, eq, lt, lte, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { z } from 'zod';
import type { ActivityEntry } from './activity';
import { Database } from './database';
import { joinedComponents } from './draft-components';
import type { DraftedCollection } from './draft-records';
import {
  type DraftKind,
  draftedCollection,
  draftedComponent,
  draftedPage,
  draftedRemoval,
  draftedVariable,
} from './draft-store';
import { joinedVariables } from './draft-variables';
import { parseInput } from './input';

/** Something as an entry of the activity found it, and as it left it. */
export type Versions<Item> = { before: Item | null; after: Item | null };
export type PageVersion = {
  name: string;
  document: PageDocument;
  /** Its address, where a draft says it. Revisions don't have one. */
  slug?: string | null | undefined;
};
/** What a kept draft has of a page beside its revision. */
const keptPage = z.object({ slug: z.string().nullable() });

type DraftEntry = Extract<ActivityEntry, { kind: 'draft' }>;

/** Which of the kept revisions to read. */
type Wanted =
  | { revision: number }
  | { below: number }
  | { at: Date }
  /** Exactly then, for an entry that knows more than the second. */
  | { moment: Date };

const shared = {
  components: { table: componentRevisions, schema: componentsDocument },
  variables: { table: variableRevisions, schema: variablesDocument },
  theme: { table: themeRevisions, schema: projectTheme },
} as const;

/**
 * Until when something counts as there in the moment of an entry. What was
 * saved before Studio kept the exact time says only the second.
 */
function endOf(at: Date) {
  const isExact = at.getMilliseconds() !== 0;

  return isExact ? at : new Date(at.getTime() + 999);
}

function wanted(
  { revision, createdAt }: Pick<typeof pageRevisions, 'revision' | 'createdAt'>,
  which: Wanted,
) {
  if ('revision' in which) {
    return eq(revision, which.revision);
  }

  if ('below' in which) {
    return lt(revision, which.below);
  }

  return lte(createdAt, 'moment' in which ? which.moment : endOf(which.at));
}

/** A saved revision of a page, or the newest one of those that are wanted. */
const readPage = Effect.fnUntraced(function* (
  projectId: string,
  pageId: string,
  which: Wanted,
) {
  const { db, query } = yield* Database;
  const [row] = yield* query(() =>
    db
      .select({ name: pageRevisions.name, document: pageRevisions.document })
      .from(pageRevisions)
      .where(
        and(
          eq(pageRevisions.applicationId, projectId),
          eq(pageRevisions.pageId, pageId),
          wanted(pageRevisions, which),
        ),
      )
      .orderBy(desc(pageRevisions.revision))
      .limit(1),
  );

  return row
    ? {
        name: row.name,
        document: yield* parseInput(pageDocument, JSON.parse(row.document)),
      }
    : null;
});

/** The same for what the pages of a project share. */
const readShared = Effect.fnUntraced(function* (
  projectId: string,
  kind: keyof typeof shared,
  which: Wanted,
) {
  const { db, query } = yield* Database;
  const { table } = shared[kind];
  const [row] = yield* query(() =>
    db
      .select({ document: table.document })
      .from(table)
      .where(
        and(
          eq(table.applicationId, projectId),
          // The tables have the same columns for this.
          wanted(table as typeof pageRevisions & typeof table, which),
        ),
      )
      .orderBy(desc(table.revision))
      .limit(1),
  );

  return row && JSON.parse(row.document);
});

/** The components, variables and theme that a project had. */
const readComponents = Effect.fnUntraced(function* (
  projectId: string,
  which: Wanted,
) {
  const stored = yield* readShared(projectId, 'components', which);

  return stored
    ? (yield* parseInput(shared.components.schema, stored)).components
    : [];
});

const readVariables = Effect.fnUntraced(function* (
  projectId: string,
  which: Wanted,
) {
  const stored = yield* readShared(projectId, 'variables', which);

  return stored
    ? (yield* parseInput(shared.variables.schema, stored)).variables
    : [];
});

const readTheme = Effect.fnUntraced(function* (
  projectId: string,
  which: Wanted,
) {
  const stored = yield* readShared(projectId, 'theme', which);

  return stored ? yield* parseInput(shared.theme.schema, stored) : null;
});

/** What an entry changed, with both versions of what the project keeps. */
export type EntryVersions = {
  at: Date;
  /** The app that it is about, if it says so. */
  partId: string | undefined;
  pages: ReadonlyMap<string, Versions<PageVersion>>;
  components: Versions<Component[]> | undefined;
  variables: Versions<Variable[]> | undefined;
  theme: Versions<ProjectTheme> | undefined;
  /** The collections that only a discarded draft had, or had otherwise. */
  collections: DraftedCollection[];
  /** What else a draft changed, as it was kept. */
  others: KeptChange[];
};
type KeptChange = {
  kind: string;
  id: string;
  name: string | null;
  document: unknown;
  before: unknown;
};

const nothing = {
  pages: new Map(),
  components: undefined,
  variables: undefined,
  theme: undefined,
  collections: [],
  others: [],
} satisfies Partial<EntryVersions>;

/** Both versions of what a draft changed, as it was accepted or discarded. */
const draftVersions = Effect.fnUntraced(function* (
  projectId: string,
  { id: closedId, outcome, draft, at }: DraftEntry,
) {
  const { db, query } = yield* Database;
  const [closed] = yield* query(() =>
    db
      .select({ resourceId: closedDrafts.resourceId })
      .from(closedDrafts)
      .where(eq(closedDrafts.id, closedId)),
  );
  const rows = yield* query(() =>
    db
      .select()
      .from(closedDraftChanges)
      .where(eq(closedDraftChanges.closedId, closedId))
      .orderBy(asc(sql`${closedDraftChanges}.rowid`)),
  );
  const partId = draft === 'theme' ? undefined : closed?.resourceId;
  const scope = { apps: partId ? [partId] : [] };
  const pages = new Map<string, Versions<PageVersion>>();
  const components: Parameters<typeof joinedComponents>[1] & unknown[] = [];
  const variables: Parameters<typeof joinedVariables>[1] & unknown[] = [];
  const collections: DraftedCollection[] = [];
  const removed: { id: string; kind: string }[] = [];
  const others: KeptChange[] = [];
  const saved: { component?: number; variable?: number; theme?: number } = {};
  let proposed: ProjectTheme | null = null;

  for (const row of rows) {
    const { resourceId: id, revision, name } = row;
    const kind = row.kind as DraftKind | 'theme';
    const stored = row.document === null ? null : JSON.parse(row.document);
    const removal =
      kind === 'removal' ? yield* parseInput(draftedRemoval, stored) : null;
    const subject = removal?.kind ?? kind;

    if (
      revision !== null &&
      (subject === 'component' || subject === 'variable' || subject === 'theme')
    ) {
      saved[subject] = revision;
    }

    if (removal) {
      removed.push({ id, kind: removal.kind });
    }

    if (subject === 'page') {
      pages.set(id, yield* pageVersions(projectId, { id, at, removal, row }));
    } else if (subject === 'component' && !removal && stored) {
      components.push({
        ...(yield* parseInput(draftedComponent, stored)),
        id,
        scope,
      });
    } else if (subject === 'variable' && !removal && stored) {
      variables.push({
        ...(yield* parseInput(draftedVariable, stored)),
        id,
        scope: { project: false, pages: [], ...scope },
      });
    } else if (subject === 'theme') {
      proposed = stored && (yield* parseInput(projectTheme, stored));
    } else if (subject !== 'component' && subject !== 'variable') {
      others.push({
        kind,
        id,
        name,
        document: stored,
        before: row.before === null ? null : JSON.parse(row.before),
      });

      if (kind === 'collection' && outcome === 'discarded') {
        collections.push({
          ...(yield* parseInput(draftedCollection, stored)),
          id,
        });
      }
    }
  }

  /** The two revisions around one that was saved, or the one there was. */
  function around(revision: number | undefined) {
    return revision === undefined
      ? { before: { at }, after: undefined }
      : { before: { below: revision }, after: { revision } };
  }

  const isIn = (kind: string) => removed.some((item) => item.kind === kind);
  const result: EntryVersions = {
    ...nothing,
    at,
    partId,
    pages,
    collections,
    others,
  };

  if (components.length > 0 || isIn('component')) {
    const { before, after } = around(saved.component);
    const had = yield* readComponents(projectId, before);

    result.components = {
      before: had,
      after: after
        ? yield* readComponents(projectId, after)
        : joinedComponents(had, components, removed),
    };
  }

  if (variables.length > 0 || isIn('variable')) {
    const { before, after } = around(saved.variable);
    const had = yield* readVariables(projectId, before);

    result.variables = {
      before: had,
      after: after
        ? yield* readVariables(projectId, after)
        : joinedVariables(had, variables, removed),
    };
  }

  if (draft === 'theme') {
    const { before, after } = around(saved.theme);

    result.theme = {
      before: yield* readTheme(projectId, before),
      after: after ? yield* readTheme(projectId, after) : proposed,
    };
  }

  return result;
});

/** The address that a kept draft has of a page, before or after it. */
function keptAddress(stored: string | null) {
  return stored === null
    ? Effect.succeed({})
    : parseInput(keptPage, JSON.parse(stored));
}

const pageVersions = Effect.fnUntraced(function* (
  projectId: string,
  {
    id,
    at,
    removal,
    row: { revision, document, before: stored },
  }: {
    id: string;
    at: Date;
    removal: unknown;
    row: Pick<
      typeof closedDraftChanges.$inferSelect,
      'revision' | 'document' | 'before'
    >;
  },
) {
  if (removal) {
    return {
      before: yield* readPage(projectId, id, { at }),
      after: null,
    } satisfies Versions<PageVersion>;
  }

  if (revision !== null) {
    const [before, after] = [
      yield* readPage(projectId, id, { below: revision }),
      yield* readPage(projectId, id, { revision }),
    ];

    return {
      before: before && { ...before, ...(yield* keptAddress(stored)) },
      after: after && { ...after, ...(yield* keptAddress(document)) },
    } satisfies Versions<PageVersion>;
  }

  // One that was discarded is beside what its agent started from.
  const { base, ...after } = yield* parseInput(
    draftedPage,
    JSON.parse(document!),
  );
  const before =
    base === undefined
      ? null
      : // Its run of autosaves can have replaced it.
        yield* readPage(projectId, id, { below: base + 1 });

  return {
    before: before && { ...before, ...(yield* keptAddress(stored)) },
    after,
  } satisfies Versions<PageVersion>;
});

/**
 * What an entry found and what it left. `from` is the first revision of a few
 * in a row that show as one entry. There is nothing for what keeps no versions.
 */
export const entryVersions = Effect.fnUntraced(function* (
  projectId: string,
  entry: ActivityEntry,
  from: number | undefined,
) {
  if (entry.kind === 'draft') {
    return yield* draftVersions(projectId, entry);
  }

  if (entry.kind === 'event' && entry.event === 'page.deleted' && entry.page) {
    const { at, page } = entry;

    return {
      ...nothing,
      at,
      partId: yield* appOfPage(projectId, page.id),
      pages: new Map([
        [
          page.id,
          {
            // Someone can have recovered and saved it right after.
            before: yield* readPage(projectId, page.id, { moment: at }),
            after: null,
          },
        ],
      ]),
    } satisfies EntryVersions;
  }

  if (!('revision' in entry)) {
    return undefined;
  }

  const { at, revision } = entry;
  const before = { below: Math.min(from ?? revision, revision) };
  const after = { revision };
  const result: EntryVersions = { ...nothing, at, partId: undefined };

  switch (entry.kind) {
    case 'page':
      result.partId = yield* appOfPage(projectId, entry.pageId);
      result.pages = new Map([
        [
          entry.pageId,
          {
            before: yield* readPage(projectId, entry.pageId, before),
            after: yield* readPage(projectId, entry.pageId, after),
          },
        ],
      ]);
      break;
    case 'components':
      result.components = {
        before: yield* readComponents(projectId, before),
        after: yield* readComponents(projectId, after),
      };
      break;
    case 'variables':
      result.variables = {
        before: yield* readVariables(projectId, before),
        after: yield* readVariables(projectId, after),
      };
      break;
    case 'theme':
      result.theme = {
        before: yield* readTheme(projectId, before),
        after: yield* readTheme(projectId, after),
      };
  }

  return result;
});

const appOfPage = Effect.fnUntraced(function* (
  projectId: string,
  pageId: string,
) {
  const { db, query } = yield* Database;
  const [page] = yield* query(() =>
    db
      .select({ partId: projectPages.partId })
      .from(projectPages)
      .where(
        and(
          eq(projectPages.id, pageId),
          eq(projectPages.applicationId, projectId),
        ),
      ),
  );

  return page?.partId ?? projectId;
});

/**
 * The pages that were deleted at some moment, also those that someone brought
 * back later. The newest time that this changed before then says so.
 */
function deletedThen(projectId: string, until: number) {
  return sql`(SELECT id FROM (SELECT id, operation, max(at) FROM (
    SELECT resource_id AS id, operation, created_at AS at FROM audit_events WHERE application_id = ${projectId} AND created_at <= ${until} AND operation IN ('page.deleted', 'page.restored') AND resource_id IS NOT NULL
    UNION ALL
    SELECT removed.resource_id, 'page.deleted', closed.closed_at FROM closed_drafts closed JOIN closed_draft_changes removed ON removed.closed_id = closed.id WHERE closed.application_id = ${projectId} AND closed.closed_at <= ${until} AND closed.outcome = 'accepted' AND removed.kind = 'removal' AND removed.document ->> '$.kind' = 'page'
  ) GROUP BY id) WHERE operation = 'page.deleted')`;
}

/**
 * An app's pages at some moment, in the order they were made, with one version
 * of those that an entry changed.
 */
const pagesAt = Effect.fnUntraced(function* (
  projectId: string,
  partId: string,
  { at, pages }: EntryVersions,
  version: keyof Versions<unknown>,
) {
  const { db, query } = yield* Database;
  const until = endOf(at);
  const changed = JSON.stringify([...pages.keys()]);
  const rows = yield* query(() =>
    db
      .select({
        id: projectPages.id,
        slug: projectPages.slug,
        name: pageRevisions.name,
        document: pageRevisions.document,
      })
      .from(projectPages)
      .innerJoin(
        pageRevisions,
        and(
          eq(pageRevisions.pageId, projectPages.id),
          eq(pageRevisions.applicationId, projectPages.applicationId),
        ),
      )
      .where(
        and(
          eq(projectPages.applicationId, projectId),
          sql`coalesce(${projectPages.partId}, ${projectId}) = ${partId}`,
          sql`(${projectPages.id} IN (SELECT value FROM json_each(${changed})) OR (${projectPages.createdAt} <= ${until.getTime()} AND (${projectPages.deletedAt} IS NULL OR ${projectPages.deletedAt} > ${until.getTime()}) AND ${projectPages.id} NOT IN ${deletedThen(projectId, until.getTime())}))`,
          // One made just before can have been saved after that moment only.
          sql`${pageRevisions.revision} = coalesce((SELECT max(own.revision) FROM page_revisions own WHERE own.page_id = ${projectPages.id} AND own.created_at <= ${until.getTime()}), (SELECT min(own.revision) FROM page_revisions own WHERE own.page_id = ${projectPages.id}))`,
        ),
      )
      .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
  );

  /** The address a page had then. Null is one that follows its name. */
  const slugThen = ({ id, slug }: (typeof rows)[number]) => {
    const then = pages.get(id)?.[version]?.slug;

    return then === undefined ? slug : then;
  };

  const shown = rows.filter(
    ({ id }) => !pages.has(id) || pages.get(id)?.[version],
  );

  /** That address, unless another page is shown with it. */
  const addressOf = (page: (typeof rows)[number]) => {
    const then = slugThen(page);
    const isTaken =
      then !== null &&
      shown.some((other) => other.id !== page.id && slugThen(other) === then);

    return isTaken ? page.slug : then;
  };

  const saved = yield* Effect.forEach(rows, (row) => {
    const versions = pages.get(row.id);

    return versions
      ? Effect.succeed(
          versions[version] && {
            ...row,
            ...versions[version],
            slug: addressOf(row),
          },
        )
      : parseInput(pageDocument, JSON.parse(row.document)).pipe(
          Effect.map((document) => ({ ...row, document })),
        );
  });
  const known = new Set(rows.map(({ id }) => id));

  return [
    ...saved.flatMap((page) => (page ? [page] : [])),
    // Those that a discarded draft had never became the project's.
    ...[...pages].flatMap(([id, versions]) =>
      !known.has(id) && versions[version]
        ? [{ ...versions[version], id, slug: versions[version].slug ?? null }]
        : [],
    ),
  ];
});

/** An app with what its pages used, before or after an entry. */
export const appAt = Effect.fnUntraced(function* (
  projectId: string,
  partId: string,
  versions: EntryVersions,
  version: keyof Versions<unknown>,
) {
  const { at, components, variables, theme } = versions;
  const [pages, ownComponents, ownVariables, ownTheme] = yield* Effect.all(
    [
      pagesAt(projectId, partId, versions, version),
      components
        ? Effect.succeed(components[version] ?? [])
        : readComponents(projectId, { at }),
      variables
        ? Effect.succeed(variables[version] ?? [])
        : readVariables(projectId, { at }),
      theme ? Effect.succeed(theme[version]) : readTheme(projectId, { at }),
    ],
    { concurrency: 'unbounded' },
  );

  return {
    pages,
    components: ownComponents,
    variables: ownVariables,
    theme: ownTheme ?? undefined,
  };
});
