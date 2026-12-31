import {
  auditEvents,
  pageRevisions,
  projectPages,
  projectParts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  appFrames,
  appPartKinds,
  conditionReferences,
  createPageDocument,
  homePageId,
  InvalidPageLinkError,
  isAppPart,
  itemPageAddress,
  nodeActions,
  nodeVariables,
  type PageDocument,
  type PageRole,
  PageSlugTakenError,
  pageAddress,
  pageAddressSlug,
  pageDocument,
  pageName,
  pageReaders,
  pageRoleOf,
  type RequiredActions,
  RevisionConflictError,
  readPageDocument,
  rolePageDocument,
  rolePages,
  variableReaches,
  withoutHidden,
  withPageFrame,
} from '@texivora/kernel';
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  ne,
  not,
  sql,
} from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import { Applications } from './applications';
import { autosaveOf, pageReleased } from './autosaves';
import { Checkpoint } from './checkpoint';
import { type ChangedPage, Components } from './components';
import { Database } from './database';
import { joinedComponents } from './draft-components';
import type { Drafted } from './draft-records';
import { ElementLimits } from './element-limits';
import { Execution } from './execution';
import {
  hiddenVersion,
  readHidden,
  seesPage,
  wholePage,
} from './hidden-content';
import { parseInput } from './input';
import { isInProject } from './ownership';
import { checkElements } from './page-elements';
import { listedPageOrder, pageOrder } from './page-order';
import { checkedSettings } from './page-settings';
import { activeAppPart } from './parts';
import { Variables } from './variables';

/** The document without a role, which only creating a page can give it. */
function ordinary({ role: _, ...document }: PageDocument): PageDocument {
  return document;
}

/** The document of a role's page, which is one page whatever it says. */
function rolePage(
  { itemsOf: _, ...document }: PageDocument,
  role: NonNullable<PageDocument['role']>,
): PageDocument {
  return { ...document, role };
}

const makePages = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const applicationsService = yield* Applications;
  const variablesService = yield* Variables;
  const componentsService = yield* Components;
  const elementLimits = yield* ElementLimits;
  const execution = yield* Execution;
  const { db } = database;

  // Pages belong to an app part of the project that is not archived.
  const scope = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    actions: RequiredActions = 'editor.editPages',
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      actions,
    );
    const [part] = yield* database.query(() =>
      db
        .select({ id: projectParts.id, kind: projectParts.kind })
        .from(projectParts)
        .where(
          and(
            eq(projectParts.id, partId),
            eq(projectParts.applicationId, projectId),
            inArray(projectParts.kind, [...appPartKinds]),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (!part || !isAppPart(part.kind)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      project,
      actor,
      kind: part.kind,
      authorized: sql`${isInProject(actor.id, projectId)} AND ${activeAppPart(projectId, partId)}`,
    };
  });

  // Slugs are unique among an app's pages that are not deleted.
  const slugInUse = (partId: string, pageId: string, slug: string | null) =>
    slug === null
      ? Effect.succeed(false)
      : database
          .query(() =>
            db
              .select({ id: projectPages.id })
              .from(projectPages)
              .where(
                and(
                  eq(projectPages.partId, partId),
                  eq(projectPages.slug, slug),
                  ne(projectPages.id, pageId),
                  isNull(projectPages.deletedAt),
                ),
              ),
          )
          .pipe(Effect.map((rows) => rows.length > 0));

  const hiddenFor = (projectId: string) =>
    readHidden(projectId).pipe(Effect.provideService(Checkpoint, checkpoint));

  /**
   * The page that a site opens with, whoever asks. Which one it is does not
   * depend on what they see.
   */
  const readHomeId = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const rows = yield* database.query(() =>
      db
        .select({ id: projectPages.id })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            eq(projectPages.partId, partId),
            isNull(projectPages.deletedAt),
            sql`${pageOrder} = 0`,
          ),
        )
        .orderBy(...listedPageOrder),
    );

    return homePageId(rows, partId);
  });

  /**
   * The pages of an app that someone sees, in the order they were made, then
   * its role pages.
   */
  const listPages = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const { authorized } = yield* scope(projectId, partId, pageReaders);
    const hidden = yield* hiddenFor(projectId);
    const homeId = yield* readHomeId(projectId, partId);
    const pages = yield* database.query(() =>
      db
        .select({
          ...getTableColumns(projectPages),
          /** The collection that it is made for each item of. */
          itemsOf: sql<
            string | null
          >`json_extract(${pageRevisions.document}, '$.itemsOf')`,
        })
        .from(projectPages)
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            eq(projectPages.partId, partId),
            isNull(projectPages.deletedAt),
            authorized,
            seesPage(hidden, sql`${projectPages.id}`),
          ),
        )
        .orderBy(...listedPageOrder),
    );

    return pages.map((page) => ({ ...page, isHome: page.id === homeId }));
  });

  /**
   * The pages of an app that others can link to. It has those that the actor
   * can't see too: a link to one that is there already has to stay valid, and
   * an ID says nothing about its page.
   */
  const listLinkable = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    actions?: RequiredActions,
  ) {
    const { authorized } = yield* scope(projectId, partId, actions);

    return yield* database.query(() =>
      db
        .select({ id: projectPages.id })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            eq(projectPages.partId, partId),
            isNull(projectPages.deletedAt),
            sql`${pageOrder} = 0`,
            authorized,
          ),
        ),
    );
  });

  /**
   * The pages of the project's open apps that a collection item can link to:
   * only their IDs, names and apps, so editing content needs no `design`.
   */
  const listLinkTargets = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    yield* applicationsService.requireApplication(
      projectId,
      'editor.editItems',
    );
    const hidden = yield* hiddenFor(projectId);

    return yield* database.query(() =>
      db
        .select({
          id: projectPages.id,
          name: projectPages.name,
          partId: projectPages.partId,
        })
        .from(projectPages)
        .innerJoin(
          projectParts,
          and(
            eq(projectParts.id, projectPages.partId),
            eq(projectParts.applicationId, projectPages.applicationId),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
            inArray(projectParts.kind, [...appPartKinds]),
            isNull(projectParts.archivedAt),
            sql`${pageOrder} = 0`,
            isInProject(actor.id, projectId),
            seesPage(hidden, sql`${projectPages.id}`),
          ),
        )
        .orderBy(
          asc(projectParts.createdAt),
          asc(projectPages.createdAt),
          asc(projectPages.id),
        ),
    );
  });

  /** A page with all that is on it, also what the actor can't see. */
  const readWhole = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    actions?: RequiredActions,
  ) {
    const { actor, authorized } = yield* scope(projectId, partId, actions);
    const hidden = yield* hiddenFor(projectId);
    const [record] = yield* database.query(() =>
      db
        .select({
          page: projectPages,
          document: pageRevisions.document,
        })
        .from(projectPages)
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            eq(projectPages.partId, partId),
            eq(projectPages.id, pageId),
            isNull(projectPages.deletedAt),
            authorized,
            seesPage(hidden, sql`${pageId}`),
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const stored: unknown = JSON.parse(record.document);
    const document = yield* parseInput(pageDocument, stored);
    const read = readPageDocument(stored);

    return {
      ...record.page,
      // A role page has no address of its own.
      slug:
        record.page.slug && !pageRoleOf(record.page.slug)
          ? pageAddressSlug(record.page.slug)
          : null,
      // The trigger requires the part, which the stored column cannot say.
      partId,
      document,
      // What converting an older stored version could not keep exactly.
      conversionNotes: read.success ? read.notes : [],
    };
  });

  /** A page as the actor sees it. */
  const getPage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    actions?: RequiredActions,
  ) {
    const page = yield* readWhole(projectId, partId, pageId, actions);
    const hidden = (yield* hiddenFor(projectId)).elementsOf(pageId);
    const document = withoutHidden(page.document, hidden);

    return {
      ...page,
      document,
      hiddenVersion: hiddenVersion(hidden),
      conversionNotes: page.conversionNotes.filter(({ nodeId }) =>
        document.nodes.some(({ id }) => id === nodeId),
      ),
    };
  });

  /**
   * Creates an empty page, or with `role`, the app's one page for it, which
   * starts with the design sites show until then.
   */
  const createPage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: unknown,
    role?: PageRole | undefined,
  ) {
    const { project, actor, kind, authorized } = yield* scope(
      projectId,
      partId,
    );
    const name = yield* parseInput(pageName, input);
    const id = crypto.randomUUID();
    // New pages start in their app's frame: desktop for web, phone for mobile.
    const homeId = role ? yield* readHomeId(projectId, partId) : undefined;

    // Only sites have addresses that name no page.
    if (role && (kind !== 'web' || !homeId)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const slug = role ? rolePages[role].slug : null;
    const document = withPageFrame(
      role && homeId ? rolePageDocument(role, homeId) : createPageDocument(),
      appFrames[kind],
    );

    if (yield* slugInUse(partId, id, slug)) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    const [, records] = yield* database.commit(authorized, [
      db
        .insert(projectPages)
        .values({ id, applicationId: projectId, partId, name, slug })
        .returning(),
      db.insert(pageRevisions).values({
        pageId: id,
        applicationId: projectId,
        revision: 1,
        name,
        document: JSON.stringify(document),
        actorId: actor.id,
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation: 'page.created',
        executionId: execution.id,
      }),
    ]);

    // New pages are created in the current format, so nothing was converted.
    return {
      ...records[0]!,
      slug: null,
      partId,
      document,
      hiddenVersion: hiddenVersion([]),
      conversionNotes: [],
    };
  });

  /**
   * Checks that pages of an app keep what the person can't change, and only show
   * data and components they can reach.
   * What a page already had stays, even if it could not be chosen now. The
   * guard holds for as long as that is still so, and `expanded` are the pages
   * with their copies drawn.
   */
  const checkContents = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly (ChangedPage & { id: string })[],
    drafted?: Drafted,
  ) {
    const { revision, variables } = yield* variablesService.currentVariables(
      projectId,
      drafted,
    );

    yield* checkElements(pages);

    for (const { id: pageId, document, previous } of pages) {
      const page = { id: pageId, partId };
      const previousLinks = new Map(
        previous?.nodes.map((node) => [node.id, nodeVariables(node)]),
      );
      const variablesValid = document.nodes.every((node) =>
        nodeVariables(node).every(
          (id) =>
            previousLinks.get(node.id)?.includes(id) ||
            variables.variables.some(
              (variable) =>
                variable.id === id && variableReaches(variable, page),
            ),
        ),
      );
      const schemas = document.nodes.some((node) =>
        node.states?.some((state) => state.kind === 'custom'),
      )
        ? yield* variablesService.conditionSchemas(
            projectId,
            variables,
            page,
            drafted,
          )
        : [];
      const previousConditions = new Map(
        previous?.nodes.map((node) => [
          node.id,
          new Set(
            (node.states ?? []).flatMap((state) =>
              state.kind === 'custom'
                ? conditionReferences(state.condition).map((reference) =>
                    JSON.stringify(reference),
                  )
                : [],
            ),
          ),
        ]),
      );
      const conditionsValid = document.nodes.every((node) =>
        (node.states ?? []).every(
          (state) =>
            state.kind !== 'custom' ||
            conditionReferences(state.condition).every(
              (reference) =>
                previousConditions
                  .get(node.id)
                  ?.has(JSON.stringify(reference)) ||
                schemas.some(
                  (variable) =>
                    variable.id === reference.variable &&
                    variable.fields.some(
                      (column) => column.id === reference.column,
                    ),
                ),
            ),
        ),
      );

      if (!variablesValid || !conditionsValid) {
        return yield* Effect.fail(new InvalidPageLinkError(undefined));
      }
    }

    // Copies use only components offered in this app.
    const copies = yield* componentsService.checkCopies(
      projectId,
      partId,
      pages,
      drafted,
    );
    yield* elementLimits.requireKept(projectId, {
      changes: pages,
      ...(drafted && {
        removed: drafted.removed.map(({ id }) => id),
        components: (saved) =>
          joinedComponents(saved, drafted.components, drafted.removed),
      }),
    });
    const validVariables =
      revision === 0
        ? sql`NOT EXISTS (SELECT 1 FROM project_variables WHERE application_id = ${projectId})`
        : sql`EXISTS (SELECT 1 FROM project_variables WHERE application_id = ${projectId} AND revision = ${revision})`;

    return {
      guard: sql`${validVariables} AND ${copies.guard}`,
      expanded: copies.expanded,
    };
  });

  const savePage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    expectedRevision: number,
    input: {
      name: unknown;
      document: unknown;
      // Omitted details keep their current values.
      slug?: unknown;
      /** The `hiddenVersion` of the page that was changed. */
      hiddenVersion?: string | undefined;
      /** Saved by Studio on its own, so it may replace the autosave before. */
      autosave?: boolean | undefined;
    },
    /** What the person needs to be able to do, for a save of only some of it. */
    actions?: RequiredActions,
  ) {
    const { project, actor, authorized } = yield* scope(
      projectId,
      partId,
      actions,
    );
    const current = yield* readWhole(projectId, partId, pageId, actions);
    const hidden = (yield* hiddenFor(projectId)).elementsOf(pageId);

    // Without what is shown again since, saving would delete it.
    if (
      input.hiddenVersion !== undefined &&
      input.hiddenVersion !== hiddenVersion(hidden)
    ) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const name = yield* parseInput(pageName, input.name);
    const parsed = yield* parseInput(pageDocument, input.document);
    const { role } = current.document;
    const document = yield* checkedSettings(
      yield* wholePage(
        current.document,
        role ? rolePage(parsed, role) : ordinary(parsed),
        hidden,
      ),
      current.document,
    );
    const checked = yield* checkContents(projectId, partId, [
      { id: pageId, document, previous: current.document },
    ]);
    // An empty slug clears it, so publishing derives one from the name again.
    const own =
      input.slug === undefined
        ? current.slug
        : (yield* parseInput(pageAddress.or(z.literal('')), input.slug)) ||
          null;
    // A page made for each item is served under its slug, not at it.
    // A role page's slug says what it is for.
    const slug =
      role && role !== 'page'
        ? rolePages[role].slug
        : own && document.itemsOf
          ? itemPageAddress(own)
          : own;
    const slugTaken = slugInUse(partId, pageId, slug);

    if (yield* slugTaken) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    // Links inside copies stay inside the app too.
    const targets = checked.expanded
      .flatMap(({ nodes }) => nodes)
      .flatMap(nodeActions)
      .flatMap((action) => (action.type === 'navigate' ? [action.pageId] : []));
    const validTargets = sql`NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(targets)}) target WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = target.value AND application_id = ${projectId} AND part_id = ${partId} AND deleted_at IS NULL))`;
    // Links stay inside the app. Other projects' pages read as missing, so
    // the error reveals nothing about them.
    const linksValid = listLinkable(projectId, partId, actions).pipe(
      Effect.map((pages) =>
        targets.every((id) => pages.some((page) => page.id === id)),
      ),
    );

    if (!(yield* linksValid)) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const [previous] = yield* database.query(() =>
      db
        .select({
          actorId: pageRevisions.actorId,
          autosaveStartedAt: pageRevisions.autosaveStartedAt,
          published: pageReleased(projectId, pageId, expectedRevision),
        })
        .from(pageRevisions)
        .where(
          and(
            eq(pageRevisions.pageId, pageId),
            eq(pageRevisions.applicationId, projectId),
            eq(pageRevisions.revision, expectedRevision),
          ),
        ),
    );
    const run = autosaveOf(input.autosave ?? false, actor.id, previous);
    const revision = expectedRevision + 1;
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${checked.guard} AND ${validTargets} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND part_id = ${partId} AND revision = ${expectedRevision} AND deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM project_pages WHERE part_id = ${partId} AND slug = ${slug} AND id <> ${pageId} AND deleted_at IS NULL)`,
        [
          db
            .update(projectPages)
            .set({ name, revision, slug })
            .where(
              and(
                eq(projectPages.id, pageId),
                eq(projectPages.applicationId, projectId),
                eq(projectPages.partId, partId),
              ),
            )
            .returning(),
          db.insert(pageRevisions).values({
            pageId,
            applicationId: projectId,
            revision,
            name,
            document: JSON.stringify(document),
            actorId: actor.id,
            autosaveStartedAt: run.startedAt,
          }),
          // A run of autosaves keeps one revision and one audit event.
          run.replaces
            ? db.delete(pageRevisions).where(
                and(
                  eq(pageRevisions.pageId, pageId),
                  eq(pageRevisions.applicationId, projectId),
                  eq(pageRevisions.revision, expectedRevision),
                  // Unless it was published since it was read above.
                  not(pageReleased(projectId, pageId, expectedRevision)),
                ),
              )
            : db.insert(auditEvents).values({
                id: crypto.randomUUID(),
                actorId: actor.id,
                workspaceId: project.workspaceId,
                applicationId: projectId,
                operation: input.autosave ? 'page.autosaved' : 'page.saved',
                executionId: execution.id,
              }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // A target deleted or a slug taken while saving fails the same
          // guard as a stale revision.
          () =>
            Effect.all([linksValid, slugTaken]).pipe(
              Effect.flatMap(([valid, taken]) =>
                Effect.fail(
                  !valid
                    ? new InvalidPageLinkError(undefined)
                    : taken
                      ? new PageSlugTakenError(undefined)
                      : new RevisionConflictError(undefined),
                ),
              ),
            ),
        ),
      );

    // Saving writes the current format, so the saved page has no conversion notes.
    return {
      ...records[0]!,
      slug: own,
      partId,
      document: withoutHidden(document, hidden),
      hiddenVersion: hiddenVersion(hidden),
      conversionNotes: [],
    };
  });

  const deletePage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    expectedRevision: number,
  ) {
    const { project, actor, authorized } = yield* scope(projectId, partId);
    const current = yield* readWhole(projectId, partId, pageId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    yield* elementLimits.requireKept(projectId, { removed: [pageId] });
    // Without its own Not found or Error page, a site shows the default one.
    // An app keeps at least one other page.
    const role = current.document.role ?? 'page';
    const rest =
      role === 'page'
        ? sql`(SELECT COUNT(*) FROM project_pages WHERE part_id = ${partId} AND ${pageOrder} = 0 AND deleted_at IS NULL) > 1`
        : sql`TRUE`;
    const deletedAt = new Date();

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND part_id = ${partId} AND revision = ${expectedRevision} AND deleted_at IS NULL) AND ${rest}`,
      [
        db
          .update(projectPages)
          .set({ deletedAt })
          .where(
            and(
              eq(projectPages.id, pageId),
              eq(projectPages.applicationId, projectId),
              eq(projectPages.partId, partId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'page.deleted',
          executionId: execution.id,
          resourceId: pageId,
          createdAt: deletedAt,
        }),
      ],
    );
  });

  /** Has a deleted page be there again, as it was when that happened. */
  const restorePage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
  ) {
    const { project, actor, authorized } = yield* scope(projectId, partId);
    const hidden = yield* hiddenFor(projectId);
    const deleted = and(
      eq(projectPages.id, pageId),
      eq(projectPages.applicationId, projectId),
      eq(projectPages.partId, partId),
      isNotNull(projectPages.deletedAt),
    );
    const [page] = yield* database.query(() =>
      db
        .select({ slug: projectPages.slug })
        .from(projectPages)
        .where(and(deleted, seesPage(hidden, sql`${pageId}`))),
    );

    if (!page) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    if (yield* slugInUse(partId, pageId, page.slug)) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND part_id = ${partId} AND deleted_at IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM project_pages WHERE part_id = ${partId} AND slug = ${page.slug} AND id <> ${pageId} AND deleted_at IS NULL)`,
      [
        db.update(projectPages).set({ deletedAt: null }).where(deleted),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'page.restored',
          executionId: execution.id,
          resourceId: pageId,
          createdAt: new Date(),
        }),
      ],
    );
  });

  /** Deletes a page again that `restorePage` just recovered. */
  const undoRestore = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
  ) {
    const { project, actor, authorized } = yield* scope(projectId, partId);
    const deletedAt = new Date();

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND part_id = ${partId} AND deleted_at IS NULL)`,
      [
        db
          .update(projectPages)
          .set({ deletedAt })
          .where(
            and(
              eq(projectPages.id, pageId),
              eq(projectPages.applicationId, projectId),
              eq(projectPages.partId, partId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'page.deleted',
          executionId: execution.id,
          resourceId: pageId,
          createdAt: deletedAt,
        }),
      ],
    );
  });

  return {
    listPages,
    listLinkable,
    listLinkTargets,
    getPage,
    readWhole,
    createPage,
    checkContents,
    savePage,
    deletePage,
    restorePage,
    undoRestore,
  };
});

export class Pages extends Context.Service<Pages>()('@texivora/backend/Pages', {
  make: makePages,
}) {
  static layer = Layer.effect(Pages, Pages.make);
}
