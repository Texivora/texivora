import {
  AppDraftError,
  type Variable,
  variableInput,
  variableReaches,
  variableSource,
  variablesDocument,
} from '@texivora/kernel';
import {
  describeQuery,
  parseQuery,
  type QueryCollection,
} from '@texivora/queries';
import { sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { joinedCollections } from './draft-collection-changes';
import { DraftCollections } from './draft-collections';
import { joinedComponents } from './draft-components';
import { DraftItems, type ItemEdits } from './draft-items';
import {
  type Draft,
  type DraftContents,
  type DraftPage,
  DraftStore,
  type DraftVariable,
  refuse,
  requireKept,
  roomInDraft,
} from './draft-store';
import {
  joinedVariables,
  ownColumns,
  shownColumns,
  unreadableVariables,
  type VariableVersion,
  variableColumns,
  variableVersion,
} from './draft-variables';
import { parseInput } from './input';
import { savedComponents } from './saved-components';
import { appPages, savedPages } from './saved-pages';
import { Variables, writeVariables } from './variables';

/**
 * How many variables of its own an app has while it is a draft. Its preview runs
 * a query for each, and Cloudflare allows about 50 in one request.
 */
const maximumDraftVariables = 20;
const [, fixedSource, parameterSource] = variableSource.options;
/** Where a variable's data comes from, with a query as text. */
export const writtenSource = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('query'),
    sql: z.string().max(20_000),
    inputs: z.record(z.string(), variableInput).default({}),
  }),
  fixedSource,
  parameterSource,
]);

type VariableInput = {
  name?: string | undefined;
  source?: z.infer<typeof writtenSource> | undefined;
};

function storedVariable({
  id: _,
  revision: __,
  scope: ___,
  ...item
}: DraftVariable) {
  return item;
}

/** What is accepted of a draft, with the IDs of what stays in it. */
export type AcceptedContents = DraftContents & {
  items: ItemEdits;
  left: readonly string[];
};

/**
 * The variables that agents add to a draft of an app or change in it, and what
 * saves them with the collections and items they read.
 */
const makeDraftData = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const { db } = database;
  const store = yield* DraftStore;
  const variables = yield* Variables;
  const draftItems = yield* DraftItems;
  const draftCollections = yield* DraftCollections;
  const { scope, retried } = store;
  const { open } = draftItems;

  /** What a variable reads, checked against what the draft can read. */
  const checkedSource = Effect.fnUntraced(function* (
    source: z.infer<typeof writtenSource>,
    collections: readonly QueryCollection[],
  ) {
    if (source.type !== 'query') {
      return source;
    }

    const { query: parsed, problem } = parseQuery(source.sql, collections);

    if (!parsed) {
      return yield* refuse(
        `The query cannot be read: ${problem.message} It is about: ${source.sql.slice(problem.from, problem.to) || 'the whole query'}`,
      );
    }

    const { parameters } = describeQuery(parsed, collections);
    const unknown = Object.keys(source.inputs).filter(
      (name) => !parameters.some((parameter) => parameter.name === name),
    );

    if (unknown.length > 0) {
      return yield* refuse(
        `The query has no parameter for this input: ${unknown.join(', ')}.`,
      );
    }

    return { type: 'query' as const, query: parsed, inputs: source.inputs };
  });

  /** A variable with its changes, once the project could take it. */
  const checkedVariable = Effect.fnUntraced(function* (
    projectId: string,
    drafted: DraftContents,
    { revision, base, ...item }: DraftVariable,
  ) {
    const { variables: saved } = yield* variables.currentVariables(projectId);
    const others = joinedVariables(
      saved.variables,
      drafted.variables.filter(({ id }) => id !== item.id),
      drafted.removed,
    ).filter(({ id }) => id !== item.id);
    const parsed = variablesDocument.safeParse({
      ...saved,
      variables: [...others, item],
    });

    if (!parsed.success) {
      return yield* refuse(
        parsed.error.issues
          .slice(0, 5)
          .map(({ message }) => message)
          .join('\n'),
      );
    }

    return { ...parsed.data.variables.at(-1)!, revision, base };
  });

  /**
   * What the project's pages, with those of a draft in place, show that only
   * the first of two versions of a variable has. It answers for several
   * variables at once, so the pages are read once.
   */
  const columnsOnlyIn = Effect.fnUntraced(function* (
    projectId: string,
    changes: readonly (readonly [VariableVersion, VariableVersion])[],
    drafted: DraftContents,
    pages: readonly DraftPage[],
  ) {
    if (changes.length === 0) {
      return [];
    }

    const columns = changes.map(ownColumns);

    if (columns.every((own) => own.length === 0)) {
      return changes.map(() => []);
    }

    const { components } = yield* savedComponents(projectId);
    const saved = yield* savedPages(projectId, sql`TRUE`);
    const joined = joinedComponents(
      components.components,
      drafted.components,
      drafted.removed,
    );

    const shown = [
      ...saved
        .filter(
          ({ pageId }) =>
            ![...pages, ...drafted.removed].some(({ id }) => id === pageId),
        )
        .map(({ page, document }) => ({ name: page, document })),
      ...pages,
      ...joined.map(({ name, design }) => ({ name, document: design })),
    ];

    return changes.map(([{ variable }], index) =>
      shownColumns(variable.id, columns[index]!, shown, joined),
    );
  }, Effect.provide(reads));

  /** Refuses to take a column away that pages of the project show. */
  const requireColumns = Effect.fnUntraced(function* (
    projectId: string,
    versions: readonly [VariableVersion, VariableVersion],
    drafted: DraftContents,
    pages: readonly DraftPage[],
  ) {
    const [lost = []] = yield* columnsOnlyIn(
      projectId,
      [versions],
      drafted,
      pages,
    );

    if (lost.length > 0) {
      return yield* refuse(
        `${versions[0].variable.name} would no longer have what others show of it: ${lost.map(({ page, column }) => `${column} on ${page}`).join(', ')}. Change those first.`,
      );
    }
  });

  /** Whether an app, or a page of it, is offered a variable. */
  const reachesApp = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    item: Variable,
  ) {
    const pages =
      item.scope.pages.length > 0 ? yield* appPages(projectId, partId) : [];

    return [{ id: partId }, ...pages].some(({ id }) =>
      variableReaches(item, { id, partId }),
    );
  }, Effect.provide(reads));

  /** A variable the draft does not change yet, as the project has it now. */
  const savedVariable = Effect.fnUntraced(function* (
    projectId: string,
    draft: Draft,
    variableId: string,
  ) {
    yield* requireKept(draft, variableId);
    const { app, edits } = draft;
    const { variables: saved } = yield* variables.currentVariables(projectId);
    const item = saved.variables.find(({ id }) => id === variableId);

    if (!edits || !item || !(yield* reachesApp(projectId, app.id, item))) {
      return yield* Effect.fail(new AppDraftError({ reason: 'variable' }));
    }

    return {
      ...item,
      revision: 0,
      base: variableVersion(item),
    } satisfies DraftVariable;
  });

  const addVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: { name: string; source: z.infer<typeof writtenSource> },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const id = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections } = yield* open(projectId, draftId);

        if (draft.variables.length >= maximumDraftVariables) {
          return yield* Effect.fail(new AppDraftError({ reason: 'variables' }));
        }

        const item = yield* checkedVariable(projectId, drafted, {
          id,
          revision: 1,
          name: input.name,
          source: (yield* checkedSource(
            input.source,
            collections,
          )) as DraftVariable['source'],
          scope: { project: false, apps: [draft.app.id], pages: [] },
          loading: 'automatic',
        });
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'variable', id, document: storedVariable(item) },
          roomInDraft(draftId, 'variable', maximumDraftVariables),
        );

        return { ...item, columns: variableColumns(item, collections) };
      }),
    );
  });

  /**
   * Changes a variable. The first change to one the project has already takes
   * it into the draft.
   */
  const changeVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    variableId: string,
    input: VariableInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections } = yield* open(projectId, draftId);
        const own = drafted.variables.find(({ id }) => id === variableId);

        if (!own && draft.variables.length >= maximumDraftVariables) {
          return yield* Effect.fail(new AppDraftError({ reason: 'variables' }));
        }

        const saved =
          own ?? (yield* savedVariable(projectId, draft, variableId));
        const item = yield* checkedVariable(projectId, drafted, {
          ...saved,
          name: input.name ?? saved.name,
          source: input.source
            ? ((yield* checkedSource(
                input.source,
                collections,
              )) as DraftVariable['source'])
            : saved.source,
        });
        yield* requireColumns(
          projectId,
          [
            { variable: saved, collections },
            { variable: item, collections },
          ],
          drafted,
          yield* store.readPages(draftId),
        );
        const columns = variableColumns(item, collections);

        if (!own) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'variable',
              id: variableId,
              document: storedVariable(item),
            },
            roomInDraft(draftId, 'variable', maximumDraftVariables),
          );

          return { ...item, revision: 1, columns };
        }

        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'variable',
          saved,
          storedVariable(item),
        );

        return {
          ...item,
          revision,
          columns,
        };
      }),
    );
  });

  /**
   * Takes a variable out of a draft. One that the project has only loses its
   * changes, once nothing in the draft shows what is new in it.
   */
  const removeVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    variableId: string,
  ) {
    const { drafted, collections } = yield* open(projectId, draftId);
    const changed = drafted.variables.find(({ id }) => id === variableId);
    const { variables: joined } = yield* variables.currentVariables(projectId);
    const saved = joined.variables.find(({ id }) => id === variableId);

    if (changed && saved) {
      yield* requireColumns(
        projectId,
        [
          { variable: changed, collections },
          { variable: saved, collections },
        ],
        drafted,
        yield* store.readPages(draftId),
      );
    }

    return yield* store.removeChange(
      projectId,
      draftId,
      'variable',
      variableId,
    );
  });

  /**
   * What adds the draft's data to the project along with its app, and what
   * that depends on.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    { items: itemEdits, left, ...drafted }: AcceptedContents,
    now: Date,
    actorId: string,
  ) {
    const project = yield* variables.backendCollections(projectId);
    const { collections } = drafted;
    const content = yield* draftCollections.acceptance(
      projectId,
      collections,
      project,
      now,
    );
    const current = yield* variables.currentVariables(projectId);
    const all = joinedCollections(project.saved, collections, drafted.removed);

    const broken = unreadableVariables(drafted.variables, all);

    if (broken.length > 0) {
      return yield* refuse(
        `The project no longer has what these variables read: ${broken.map(({ name }) => name).join(', ')}.`,
      );
    }

    const items = yield* draftItems.acceptance(
      projectId,
      draftId,
      collections.filter(({ base }) => base === undefined),
      itemEdits,
      left,
      now,
    );
    const variablesUnchanged = sql`coalesce((SELECT revision FROM project_variables WHERE application_id = ${projectId}), 0) = ${current.revision}`;

    return {
      guard: sql`${variablesUnchanged} AND ${content.guard} AND ${items.guard}`,
      statements: [
        ...content.statements,
        ...items.statements,
        ...(drafted.variables.length > 0 ||
        drafted.removed.some(({ kind }) => kind === 'variable')
          ? writeVariables(db, {
              projectId,
              revision: current.revision + 1,
              variables: yield* parseInput(variablesDocument, {
                ...current.variables,
                variables: joinedVariables(
                  current.variables.variables,
                  drafted.variables,
                  drafted.removed,
                ),
              }),
              actorId,
              updatedAt: now,
            })
          : []),
      ],
    };
  });

  return {
    addVariable,
    changeVariable,
    removeVariable,
    reachesApp,
    columnsOnlyIn,
    acceptance,
  };
});

export class DraftData extends Context.Service<DraftData>()(
  '@texivora/backend/DraftData',
  { make: makeDraftData },
) {
  static layer = Layer.effect(DraftData, DraftData.make);
}
