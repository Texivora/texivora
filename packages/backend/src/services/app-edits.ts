import { draftChanges, drafts, projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  nodeActions,
  type PageDocument,
  PageEditError,
  PageSlugTakenError,
  pageAddressSlug,
  pageChanges,
  pageRoleOf,
  slugFromName,
} from '@texivora/kernel';
import { and, eq, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { findApprovedAgent } from '../agents/approved';
import { Config } from '../config/config';
import { AppDrafts, asPage } from './app-drafts';
import { Database } from './database';
import { addPages, addRevisions, changePages } from './draft-pages';
import { draftExpiry, insertDraft, openAppDrafts } from './draft-records';
import {
  countChange,
  type Draft,
  type DraftContents,
  type DraftPage,
  DraftStore,
  versionOf,
} from './draft-store';
import { DrawnSites, type UndrawnPage } from './drawn-sites';
import { activeAppPart } from './parts';
import { appPages } from './saved-pages';
import { pageFile, SitePages, shownImages, siteFiles } from './site-pages';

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

/** The app's pages with those of a draft in place of its own. */
function withChanges(
  saved: readonly SavedPage[],
  changes: readonly DraftPage[],
): UndrawnPage[] {
  return [
    ...saved.map((page) => {
      const change = changes.find(({ id }) => id === page.id);

      return change
        ? {
            ...change,
            // A page for errors keeps the slug that says what it is for.
            slug: pageRoleOf(page.slug) ? page.slug : change.slug,
          }
        : page;
    }),
    ...changes.filter(({ base }) => base === undefined),
  ];
}

/**
 * The version of a draft and of the pages it changes. A person who accepts it
 * has seen both, so nothing they saved since is replaced unseen.
 */
function editsVersion({ changes }: Draft, saved: readonly SavedPage[]) {
  return versionOf([
    ...changes,
    ...saved
      .filter(({ id }) => changes.some((change) => change.id === id))
      // Publishing gives a page its address without a new revision.
      .map(({ id, revision, slug }) => ({
        id,
        revision: `${revision}/${slug ?? ''}`,
      })),
  ]);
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

/**
 * Changes that agents draft to the pages of an app that is there. The person
 * they are for looks at each page before and after, and accepts all of them
 * or only some.
 */
const makeAppEdits = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query, commit } = database;
  const store = yield* DraftStore;
  const appDrafts = yield* AppDrafts;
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
    const pages = yield* store.readPages(draftId);
    const isNew = ({ base }: DraftPage) => base === undefined;

    return {
      draft,
      name,
      saved,
      // As the app lists them, with the new ones last. Someone can delete a
      // page while an agent changes it, and that is final.
      pages: [
        ...saved.flatMap((own) =>
          pages
            .filter((page) => page.id === own.id && !isNew(page))
            .map((page) => addressedPage(page, own)),
        ),
        ...pages.filter(isNew),
      ],
      version: editsVersion(draft, saved),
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
      fileOf: (pageId: string) => pageFile(site, drawn, pageId),
    };
  });

  /** The same for the items of a draft, which come with any of its pages. */
  const requireItemLinks = Effect.fnUntraced(function* (
    draftId: string,
    leftOut: readonly DraftPage[],
  ) {
    const items = yield* store.readDocuments(draftId, ['item']);
    const target = leftOut.find(({ id }) =>
      items.some(({ document }) => document.includes(id)),
    );

    if (target) {
      return yield* Effect.fail(
        new PageEditError({
          problem: `An item of a new collection links to ${target.name}, which is new and left out. Accept ${target.name} too.`,
        }),
      );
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
    const { draft, name, saved, pages, version } = yield* open(
      projectId,
      draftId,
    );
    const { app } = draft;
    const drafted = yield* store.readDrafted(draftId, app.id);
    const { files, fileOf } = yield* draw(
      project,
      app.id,
      withChanges(saved, pages),
      drafted,
    );

    return {
      appId: app.id,
      name,
      agent: findApprovedAgent(app.agentId)?.name ?? app.agentId,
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
      added: {
        components: drafted.components.map((item) => item.name),
        collections: drafted.collections.map((item) => item.name),
        variables: drafted.variables.map((item) => item.name),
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
    const { draft, saved } = yield* open(projectId, draftId);
    const { files, fileOf } = yield* draw(project, draft.app.id, saved);

    return {
      files,
      pages: saved.map(({ id }) => ({ id, file: fileOf(id) })),
    };
  });

  /**
   * Saves the chosen pages of a draft in their app, with everything new that
   * the draft has for them to use. The other pages stay in the draft.
   */
  const acceptEdits = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    version: string,
    pageIds: readonly string[],
  ) {
    yield* store.requirePerson;
    const { actor, audit, authorized } = yield* scope(projectId);
    const {
      draft,
      saved,
      pages,
      version: current,
    } = yield* open(projectId, draftId);
    const partId = draft.app.id;
    const chosen = pages.filter(({ id }) => pageIds.includes(id));
    const leftOut = pages.filter(({ id }) => !pageIds.includes(id));

    if (
      current !== version ||
      chosen.length !== new Set(pageIds).size ||
      (chosen.length === 0 && leftOut.length > 0)
    ) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    const drafted = yield* store.readDrafted(draftId, partId);
    yield* requireLinks(
      [...chosen, ...drafted.components.map(asPage)],
      leftOut.filter(({ base }) => base === undefined),
    );
    yield* requireItemLinks(
      draftId,
      leftOut.filter(({ base }) => base === undefined),
    );
    const after = withChanges(saved, chosen);
    const slugs = after.flatMap(({ slug }) => (slug ? [slug] : []));

    if (new Set(slugs).size < slugs.length) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    const now = new Date();
    const contents = yield* appDrafts.acceptance(
      projectId,
      draft,
      drafted,
      chosen.map((page) => ({
        ...page,
        previous: saved.find(({ id }) => id === page.id)?.document,
      })),
      after.filter(({ slug }) => !pageRoleOf(slug)),
      { now, actorId: actor.id },
    );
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
    const kept = JSON.stringify(leftOut.map(({ id }) => id));

    yield* commit(
      sql`${authorized} AND ${activeAppPart(projectId, partId)} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${savedUnchanged} AND ${contents.guard}`,
      [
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
        countChange(db, draftId),
        leftOut.length > 0
          ? db
              .delete(draftChanges)
              .where(
                and(
                  eq(draftChanges.draftId, draftId),
                  ne(draftChanges.kind, 'edits'),
                  sql`(${draftChanges.kind} <> 'page' OR ${draftChanges.resourceId} NOT IN (SELECT value FROM json_each(${kept})))`,
                ),
              )
          : db.delete(drafts).where(eq(drafts.id, draftId)),
        audit('app_draft.edits_accepted'),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on a change that
        // was saved since.
        () => Effect.fail(new AppDraftError({ reason: 'changed' })),
      ),
    );

    return {
      appId: partId,
      pages: chosen.length,
      left: leftOut.length,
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
