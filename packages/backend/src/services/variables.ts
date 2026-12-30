import type { Database as Db } from '@texivora/database';
import {
  auditEvents,
  projectPages,
  projectParts,
  projectVariables,
  variableRevisions,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  createVariablesDocument,
  keepScopesWithin,
  pageVariables,
  type ScopedPage,
  type Variable,
  VariableQueryError,
  VariablesConflictError,
  type VariablesDocument,
  variablesDocument,
} from '@texivora/kernel';
import {
  describeQuery,
  parseQuery,
  printQuery,
  type Query,
  readStoredQuery,
  stateConditionVariables,
} from '@texivora/queries';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Collections } from './collections';
import { Database } from './database';
import { joinedCollections } from './draft-collection-changes';
import type { Drafted } from './draft-records';
import { joinedVariables } from './draft-variables';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';

/** The kinds of part that have pages, which a scope can name. */
const appKinds = new Set(['web', 'mobile', 'extension']);

/** A stored query as text, so two trees compare by what they say. */
function queryKey(item: Variable | undefined) {
  return item?.source.type === 'query'
    ? JSON.stringify(item.source.query)
    : null;
}

/** The statements that save a revision of a project's variables. */
export function writeVariables(
  db: Db,
  {
    projectId,
    revision,
    variables,
    actorId,
    updatedAt,
  }: {
    projectId: string;
    revision: number;
    variables: VariablesDocument;
    actorId: string;
    updatedAt: Date;
  },
) {
  return [
    db
      .insert(projectVariables)
      .values({ applicationId: projectId, revision, updatedAt })
      .onConflictDoUpdate({
        target: projectVariables.applicationId,
        set: { revision, updatedAt },
      }),
    db.insert(variableRevisions).values({
      applicationId: projectId,
      revision,
      document: JSON.stringify(variables),
      actorId,
    }),
  ] as const;
}

const makeVariables = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const collectionsService = yield* Collections;
  const execution = yield* Execution;
  const { db } = database;

  // The current revision, without checking who asks. A project that never
  // saved variables has none, at revision 0.
  const savedVariables = Effect.fnUntraced(function* (projectId: string) {
    const [record] = yield* database.query(() =>
      db
        .select({
          revision: projectVariables.revision,
          updatedAt: projectVariables.updatedAt,
          document: variableRevisions.document,
        })
        .from(projectVariables)
        .innerJoin(
          variableRevisions,
          and(
            eq(variableRevisions.applicationId, projectVariables.applicationId),
            eq(variableRevisions.revision, projectVariables.revision),
          ),
        )
        .where(eq(projectVariables.applicationId, projectId)),
    );

    if (!record) {
      return {
        revision: 0,
        updatedAt: null,
        variables: createVariablesDocument(),
      };
    }

    const variables = yield* parseInput(
      variablesDocument,
      JSON.parse(record.document),
    );

    return {
      revision: record.revision,
      updatedAt: record.updatedAt,
      variables,
    };
  });

  /** The current revision, with what a draft changes of the variables. */
  const currentVariables = Effect.fnUntraced(function* (
    projectId: string,
    drafted?: Drafted,
  ) {
    const saved = yield* savedVariables(projectId);

    return {
      ...saved,
      variables: {
        ...saved.variables,
        variables: joinedVariables(
          saved.variables.variables,
          drafted?.variables,
          drafted?.removed,
        ),
      },
    };
  });

  /** The project's variables, for anyone who can read the project. */
  const getVariables = Effect.fnUntraced(function* (projectId: string) {
    yield* applicationsService.requireApplication(
      projectId,
      'workspace.viewProject',
    );

    return yield* currentVariables(projectId);
  });

  // The project's apps and pages, which are all a scope may name.
  const projectScopes = Effect.fnUntraced(function* (projectId: string) {
    const parts = yield* database.query(() =>
      db
        .select({ id: projectParts.id, kind: projectParts.kind })
        .from(projectParts)
        .where(eq(projectParts.applicationId, projectId)),
    );
    const pages = yield* database.query(() =>
      db
        .select({ id: projectPages.id })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
          ),
        ),
    );

    return {
      apps: new Set(
        parts.filter((part) => appKinds.has(part.kind)).map((part) => part.id),
      ),
      pages: new Set(pages.map((page) => page.id)),
    };
  });

  // The collections the project's Backend holds, which queries read, with what
  // a draft changes of them. `saved` are the project's own as they are.
  const backendCollections = Effect.fnUntraced(function* (
    projectId: string,
    drafted?: Drafted,
  ) {
    const { backendId, collections } =
      yield* collectionsService.backendCollections(projectId);

    if (!backendId) {
      return { backendId, collections: [], saved: [] };
    }

    return {
      backendId,
      collections: joinedCollections(
        collections,
        drafted?.collections,
        drafted?.removed,
      ),
      saved: collections,
    };
  });

  /**
   * Saves a new revision of the project's variables. Owners and designers
   * can. Each query that changed is checked again against the project's
   * collections, and scopes keep only the project's own apps and pages.
   */
  const saveVariables = Effect.fnUntraced(function* (
    projectId: string,
    expectedRevision: number,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'editor.editData',
    );
    const document = yield* parseInput(variablesDocument, input);
    const current = yield* currentVariables(projectId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new VariablesConflictError(undefined));
    }

    const saved = new Map(
      current.variables.variables.map((item) => [item.id, queryKey(item)]),
    );
    const changed = document.variables.filter(
      (item) =>
        item.source.type === 'query' && saved.get(item.id) !== queryKey(item),
    );

    if (changed.length > 0) {
      const { collections } = yield* backendCollections(projectId);

      for (const item of changed) {
        const checked =
          item.source.type === 'query'
            ? readStoredQuery(item.source.query, collections)
            : null;

        if (checked?.problem) {
          return yield* Effect.fail(
            new VariableQueryError({
              variable: item.name,
              problem: checked.problem.message,
            }),
          );
        }
      }
    }

    const scopes = yield* projectScopes(projectId);
    const variables = keepScopesWithin(document, scopes.apps, scopes.pages);
    const revision = expectedRevision + 1;
    const updatedAt = new Date();

    yield* database
      .commit(
        sql`${hasProjectPermission(actor.id, projectId, 'editor.editData')} AND coalesce((SELECT revision FROM project_variables WHERE application_id = ${projectId}), 0) = ${expectedRevision}`,
        [
          ...writeVariables(db, {
            projectId,
            revision,
            variables,
            actorId: actor.id,
            updatedAt,
          }),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'project_variables.saved',
            executionId: execution.id,
          }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Access was checked above, so the guard failed on a save that
          // landed first.
          () => Effect.fail(new VariablesConflictError(undefined)),
        ),
      );

    return { revision, updatedAt, variables };
  });

  /** Only columns returned by variables offered on this authenticated page. */
  const conditionSchemas = Effect.fnUntraced(function* (
    projectId: string,
    document: VariablesDocument,
    page: ScopedPage,
    drafted?: Drafted,
  ) {
    const { collections } = yield* backendCollections(projectId, drafted);

    return stateConditionVariables(
      pageVariables(document, page).map((variable) => {
        let columns: { key: string; name: string }[] = [
          { key: 'value', name: variable.name },
        ];

        if (variable.source.type === 'query') {
          try {
            const parsed = parseQuery(
              printQuery(variable.source.query as Query, collections),
              collections,
            );
            columns = parsed.query
              ? describeQuery(parsed.query, collections).columns
              : [];
          } catch {
            columns = [];
          }
        }

        return { id: variable.id, name: variable.name, columns };
      }),
    );
  });

  return {
    currentVariables,
    getVariables,
    saveVariables,
    conditionSchemas,
    backendCollections,
  };
});

export class Variables extends Context.Service<Variables>()(
  '@texivora/backend/Variables',
  { make: makeVariables },
) {
  static layer = Layer.effect(Variables, Variables.make);
}
