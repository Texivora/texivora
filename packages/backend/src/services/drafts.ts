import {
  applications,
  auditEvents,
  draftChanges,
  drafts,
  projectThemes,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  projectTheme,
  ThemeProposalError,
} from '@texivora/kernel';
import { checkProposal } from '@texivora/theme-import/proposal';
import { and, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import {
  agentAddress,
  agentSetups,
  connectSteps,
  findApprovedAgent,
} from '../agents/approved';
import { Config } from '../config/config';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import {
  draftChangedAt,
  draftExpiry,
  insertDraft,
  openDrafts,
} from './draft-records';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';
import { Themes } from './themes';

/** How long after its last change an agent is taken to still be at work. */
const workingFor = 60_000;

/**
 * Themes an agent proposes. A draft is apart from what is saved and remembers
 * the revision it started from, so it changes nothing by itself and never
 * replaces newer work.
 */
const makeDrafts = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applicationsService = yield* Applications;
  const themes = yield* Themes;
  const execution = yield* Execution;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  /** What an agent should know about a theme before it proposes it. */
  const checkTheme = Effect.fnUntraced(function* (
    projectId: string,
    input: unknown,
  ) {
    yield* applicationsService.requireApplication(projectId, 'design');
    const theme = yield* parseInput(projectTheme, input);
    const saved = yield* themes.currentTheme(projectId);

    return checkProposal(theme, saved.theme);
  });

  /** Keeps an agent's theme as a draft for the person it works for. */
  const proposeTheme = Effect.fnUntraced(function* (
    projectId: string,
    revision: number,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const { agent } = execution;

    // A person changes the theme itself.
    if (!agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const project = yield* applicationsService.requireApplication(
      projectId,
      'design',
    );
    const theme = yield* parseInput(projectTheme, input);
    const saved = yield* themes.currentTheme(projectId);

    if (saved.revision !== revision) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'stale' }));
    }

    const { changes, warnings } = checkProposal(theme, saved.theme);

    if (!changes) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'same' }));
    }

    const id = crypto.randomUUID();
    const now = new Date();

    yield* commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${revision})`,
      [
        ...insertDraft(
          db,
          { id, projectId, ownerId: actor.id, agentId: agent.id, now },
          [
            {
              kind: 'theme',
              resourceId: projectId,
              revision,
              document: JSON.stringify(theme),
            },
          ],
        ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'project_theme.proposed',
          executionId: execution.id,
          agentId: agent.id,
        }),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on a save that
        // landed first.
        () => Effect.fail(new ThemeProposalError({ reason: 'stale' })),
      ),
    );

    return {
      reviewAt: `${origin}/projects/${projectId}/theme?proposal=${id}`,
      expiresAt: draftExpiry(now).toISOString(),
      warnings,
    };
  });

  /** A proposed theme and the one it changes, for the person it is for. */
  const readTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    yield* applicationsService.requireApplication(projectId, 'design');
    const [draft] = yield* query(() =>
      db
        .select({
          agentId: drafts.agentId,
          revision: draftChanges.revision,
          document: draftChanges.document,
        })
        .from(drafts)
        .innerJoin(
          draftChanges,
          and(
            eq(draftChanges.draftId, drafts.id),
            eq(draftChanges.kind, 'theme'),
            eq(draftChanges.resourceId, projectId),
          ),
        )
        .where(and(eq(drafts.id, draftId), openDrafts(actor.id, projectId))),
    );

    if (!draft) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'missing' }));
    }

    const saved = yield* themes.currentTheme(projectId);

    if (saved.revision !== draft.revision) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'outdated' }));
    }

    return {
      agent: findApprovedAgent(draft.agentId)?.name ?? draft.agentId,
      proposed: yield* parseInput(projectTheme, JSON.parse(draft.document)),
      saved: saved.theme,
    };
  });

  /** The newest theme proposed to the person in this project, by its ID. */
  const latestTheme = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    yield* applicationsService.requireApplication(projectId, 'design');
    const [latest] = yield* query(() =>
      db
        .select({ id: drafts.id })
        .from(drafts)
        .innerJoin(
          draftChanges,
          and(
            eq(draftChanges.draftId, drafts.id),
            eq(draftChanges.kind, 'theme'),
          ),
        )
        .where(openDrafts(actor.id, projectId))
        .orderBy(desc(drafts.createdAt), desc(sql`${drafts}.rowid`))
        .limit(1),
    );

    return latest?.id ?? null;
  });

  /**
   * How an agent connects, for the prompt that has it propose a theme. A
   * `latestTheme` other than this one is the answer.
   */
  const askForTheme = Effect.fnUntraced(function* (projectId: string) {
    const latest = yield* latestTheme(projectId);
    const address = agentAddress(origin);

    return {
      address,
      connect: connectSteps(address),
      setups: agentSetups(address),
      latest,
    };
  });

  /**
   * What agents made for the person in any project, the newest first, without
   * themes that were outdated since. Studio asks for it all the time, so it
   * says nothing of what is in a draft.
   */
  const listWaiting = Effect.fnUntraced(function* () {
    const actor = yield* Actor;
    const now = Date.now();
    const rows = yield* query(() =>
      db
        .select({
          id: drafts.id,
          change: draftChanges.kind,
          name: sql<
            string | null
          >`json_extract(${draftChanges.document}, '$.name')`,
          agentId: drafts.agentId,
          projectId: applications.id,
          project: applications.name,
          workspaceId: workspaces.id,
          workspace: workspaces.name,
          createdAt: drafts.createdAt,
          expiresAt: drafts.expiresAt,
        })
        .from(drafts)
        .innerJoin(applications, eq(applications.id, drafts.applicationId))
        .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
        .innerJoin(
          draftChanges,
          and(
            eq(draftChanges.draftId, drafts.id),
            // Both kinds first, so the index skips an app's pages and items.
            inArray(draftChanges.kind, ['app', 'theme']),
            or(
              eq(draftChanges.kind, 'app'),
              sql`EXISTS (SELECT 1 FROM ${projectThemes} WHERE ${projectThemes.applicationId} = ${drafts.applicationId} AND ${projectThemes.revision} = ${draftChanges.revision})`,
            ),
          ),
        )
        .where(
          and(
            eq(drafts.ownerId, actor.id),
            gt(drafts.expiresAt, new Date(now)),
            hasProjectPermission(actor.id, sql`${applications.id}`, 'design'),
          ),
        )
        .orderBy(desc(drafts.createdAt), desc(sql`${drafts}.rowid`)),
    );

    return rows.map(({ agentId, createdAt, expiresAt, change, ...row }) => {
      const updatedAt = draftChangedAt(expiresAt).getTime();

      return {
        ...row,
        change: change === 'theme' ? ('theme' as const) : ('app' as const),
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        createdAt: createdAt.getTime(),
        updatedAt,
        // A theme is proposed in one go, and an app is built bit by bit.
        working: change === 'app' && now - updatedAt < workingFor,
      };
    });
  });

  /** Deletes a proposed theme that the person does not want. */
  const discardTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;

    if (execution.agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const project = yield* applicationsService.requireApplication(
      projectId,
      'design',
    );
    const theme = and(
      eq(drafts.id, draftId),
      openDrafts(actor.id, projectId),
      sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${draftChanges.draftId} = ${drafts.id} AND ${draftChanges.kind} = 'theme')`,
    );
    const [draft] = yield* query(() =>
      db.select({ id: drafts.id }).from(drafts).where(theme),
    );

    if (!draft) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'missing' }));
    }

    yield* commit(hasProjectPermission(actor.id, projectId, 'design'), [
      db.delete(drafts).where(theme),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation: 'project_theme.proposal_discarded',
        executionId: execution.id,
      }),
    ]);
  });

  return {
    checkTheme,
    proposeTheme,
    readTheme,
    latestTheme,
    askForTheme,
    listWaiting,
    discardTheme,
  };
});

export class Drafts extends Context.Service<Drafts>()(
  '@texivora/backend/Drafts',
  { make: makeDrafts },
) {
  static layer = Layer.effect(Drafts, Drafts.make);
}
