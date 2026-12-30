import {
  auditEvents,
  componentRevisions,
  projectParts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  ComponentsConflictError,
  ComponentUnavailableError,
  componentReaches,
  componentsDocument,
  conditionReferences,
  expandCopies,
  InvalidPageLinkError,
  keepComponentScopes,
  nodeVariables,
  type PageDocument,
} from '@texivora/kernel';
import { and, eq, not, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { autosaveOf, componentsReleased } from './autosaves';
import { Database } from './database';
import { joinedComponents } from './draft-components';
import type { Drafted } from './draft-records';
import { ElementLimits } from './element-limits';
import { Execution } from './execution';
import { parseInput } from './input';
import { isInProject } from './ownership';
import { elementProblems } from './page-elements';
import { savedComponents, writeComponents } from './saved-components';
import { Variables } from './variables';

/** The kinds of part that have pages, which a scope can name. */
const appKinds = new Set(['web', 'mobile', 'extension']);

/** A page about to be saved, and what it was before if it already existed. */
export type ChangedPage = {
  document: PageDocument;
  previous?: PageDocument | undefined;
};

/** The variables a main design's links and conditions name, each once. */
function designVariables(document: PageDocument) {
  return new Set(
    document.nodes.flatMap((node) => [
      ...nodeVariables(node),
      ...(node.states ?? []).flatMap((state) =>
        state.kind === 'custom'
          ? conditionReferences(state.condition).map(
              (reference) => reference.variable,
            )
          : [],
      ),
    ]),
  );
}

const makeComponents = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const variablesService = yield* Variables;
  const elementLimits = yield* ElementLimits;
  const execution = yield* Execution;
  const { db } = database;

  // The current revision, without checking who asks.
  const currentComponents = (projectId: string) =>
    savedComponents(projectId).pipe(Effect.provideService(Database, database));

  /** The project's components, for anyone who can read the project. */
  const getComponents = Effect.fnUntraced(function* (projectId: string) {
    yield* applicationsService.requireApplication(
      projectId,
      'workspace.viewProject',
    );

    return yield* currentComponents(projectId);
  });

  // The project's apps, which are all a scope may name.
  const projectApps = Effect.fnUntraced(function* (projectId: string) {
    const parts = yield* database.query(() =>
      db
        .select({ id: projectParts.id, kind: projectParts.kind })
        .from(projectParts)
        .where(eq(projectParts.applicationId, projectId)),
    );

    return new Set(
      parts.filter((part) => appKinds.has(part.kind)).map((part) => part.id),
    );
  });

  /**
   * Saves a new revision of the project's components. Owners and designers
   * can. Scopes keep only the project's own apps, and main designs may link
   * only the project's own variables.
   */
  const saveComponents = Effect.fnUntraced(function* (
    projectId: string,
    expectedRevision: number,
    input: unknown,
    autosave = false,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'editor.editComponents',
    );
    const document = yield* parseInput(componentsDocument, input);
    const current = yield* currentComponents(projectId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new ComponentsConflictError(undefined));
    }

    const problems = document.components.flatMap(({ id, design }) =>
      elementProblems(
        design,
        current.components.components.find((item) => item.id === id)?.design,
      ),
    );

    if (problems.length > 0) {
      return yield* Effect.fail(
        new InvalidInputError(undefined, {
          cause: new Error(problems.join('\n')),
        }),
      );
    }

    const saved = yield* variablesService.currentVariables(projectId);
    const known = new Set(saved.variables.variables.map((item) => item.id));
    const linksValid = document.components.every((item) =>
      [...designVariables(item.design)].every((id) => known.has(id)),
    );

    if (!linksValid) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    const apps = yield* projectApps(projectId);

    // Archived apps stay in scopes, so a restored app keeps its components.
    // A component offered in none of the project's apps is refused.
    if (
      document.components.some(
        (item) => !item.scope.apps.some((app) => apps.has(app)),
      )
    ) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const components = keepComponentScopes(document, apps);
    yield* elementLimits.requireKept(projectId, {
      components: () => components.components,
    });
    const [previous] = yield* database.query(() =>
      db
        .select({
          actorId: componentRevisions.actorId,
          autosaveStartedAt: componentRevisions.autosaveStartedAt,
          published: componentsReleased(projectId, expectedRevision),
        })
        .from(componentRevisions)
        .where(
          and(
            eq(componentRevisions.applicationId, projectId),
            eq(componentRevisions.revision, expectedRevision),
          ),
        ),
    );
    const run = autosaveOf(autosave, actor.id, previous);
    const revision = expectedRevision + 1;
    const updatedAt = new Date();

    yield* database
      .commit(
        sql`${isInProject(actor.id, projectId)} AND coalesce((SELECT revision FROM project_components WHERE application_id = ${projectId}), 0) = ${expectedRevision}`,
        [
          ...writeComponents(db, {
            projectId,
            revision,
            components,
            actorId: actor.id,
            updatedAt,
            autosaveStartedAt: run.startedAt,
          }),
          // A run of autosaves keeps one revision and one audit event.
          run.replaces
            ? db.delete(componentRevisions).where(
                and(
                  eq(componentRevisions.applicationId, projectId),
                  eq(componentRevisions.revision, expectedRevision),
                  // Unless it was published since it was read above.
                  not(componentsReleased(projectId, expectedRevision)),
                ),
              )
            : db.insert(auditEvents).values({
                id: crypto.randomUUID(),
                actorId: actor.id,
                workspaceId: project.workspaceId,
                applicationId: projectId,
                operation: autosave
                  ? 'project_components.autosaved'
                  : 'project_components.saved',
                executionId: execution.id,
              }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Access was checked above, so the guard failed on a save that
          // landed first.
          () => Effect.fail(new ComponentsConflictError(undefined)),
        ),
      );

    return { revision, updatedAt, components };
  });

  /**
   * Checks that every copy on an app's pages names a component offered in
   * the app. Copies a page already had stay valid, so a component taken out
   * of an app does not stop its pages saving. A draft's pages also use the
   * components `drafted` in it. Returns the guard that the project's own did
   * not change before the pages are written.
   */
  const checkCopies = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly ChangedPage[],
    drafted?: Drafted,
  ) {
    const saved = yield* currentComponents(projectId);
    const components = joinedComponents(
      saved.components.components,
      drafted?.components,
      drafted?.removed,
    );
    const valid = pages.every(({ document, previous }) => {
      // A copy the page already had, the same element of the same component,
      // stays; a new one, even of the same component, needs it in this app.
      const had = new Set(
        previous?.nodes.flatMap((node) =>
          node.type === 'component' ? [`${node.id}/${node.component}`] : [],
        ),
      );

      return document.nodes.every((node) => {
        if (
          node.type !== 'component' ||
          had.has(`${node.id}/${node.component}`)
        ) {
          return true;
        }

        const item = components.find(({ id }) => id === node.component);

        return item !== undefined && componentReaches(item, partId);
      });
    });

    if (!valid) {
      return yield* Effect.fail(new ComponentUnavailableError(undefined));
    }

    const guard =
      saved.revision === 0
        ? sql`NOT EXISTS (SELECT 1 FROM project_components WHERE application_id = ${projectId})`
        : sql`EXISTS (SELECT 1 FROM project_components WHERE application_id = ${projectId} AND revision = ${saved.revision})`;

    // What each page shows, with each copy drawn as its main design, so its
    // links are checked as the page's own.
    return {
      guard,
      expanded: pages.map(({ document }) => expandCopies(document, components)),
    };
  });

  return { currentComponents, getComponents, saveComponents, checkCopies };
});

export class Components extends Context.Service<Components>()(
  '@texivora/backend/Components',
  { make: makeComponents },
) {
  static layer = Layer.effect(Components, Components.make);
}
