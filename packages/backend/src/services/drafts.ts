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
  agentChangeActions,
  projectTheme,
  ThemeProposalError,
} from '@texivora/kernel';
import {
  acceptChanges,
  changeName,
  checkProposal,
  themeChanges,
} from '@texivora/theme-import/proposal';
import { and, desc, eq, gt, inArray, ne, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import {
  agentAddress,
  agentSetups,
  connectSteps,
  findApprovedAgent,
} from '../agents/approved';
import { Config } from '../config/config';
import { Actor } from './actor';
import { type Applying, readAgentAccess } from './agent-access';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { closeDraft, closingIn } from './closed-drafts';
import { Database } from './database';
import {
  draftChangedAt,
  draftExpiry,
  draftedAppName,
  insertDraft,
  openDrafts,
} from './draft-records';
import { Execution } from './execution';
import { Fonts } from './fonts';
import { parseInput } from './input';
import { isInProject } from './ownership';
import { Themes } from './themes';

/** How long after its last change an agent is taken to still be at work. */
const workingFor = 60_000;

/**
 * Themes an agent proposes. A draft is apart from what is saved and remembers
 * the revision it started from, so it changes nothing by itself and never
 * replaces newer work.
 */
const makeDrafts = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query, commit } = database;
  const applicationsService = yield* Applications;
  const checkpoint = yield* Checkpoint;
  const themes = yield* Themes;
  const fonts = yield* Fonts;
  const execution = yield* Execution;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  /** What an agent should know about a theme before it proposes it. */
  const checkTheme = Effect.fnUntraced(function* (
    projectId: string,
    input: unknown,
  ) {
    yield* applicationsService.requireApplication(projectId, 'theme.edit');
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
      'theme.edit',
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

    if ((yield* fonts.missing(projectId, theme)).length > 0) {
      return yield* Effect.fail(new ThemeProposalError({ reason: 'font' }));
    }

    const id = crypto.randomUUID();
    const now = new Date();

    yield* commit(
      sql`${isInProject(actor.id, projectId)} AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${revision})`,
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
      draftId: id,
      access: yield* readAgentAccess(projectId).pipe(
        Effect.provideService(Database, database),
      ),
      reviewAt: `${origin}/projects/${projectId}/theme?proposal=${id}`,
      expiresAt: draftExpiry(now).toISOString(),
      warnings,
    };
  });

  /** A proposed theme and the one it changes, as they are kept. */
  const openTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    yield* applicationsService.requireApplication(projectId, 'theme.edit');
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
      agentId: draft.agentId,
      revision: draft.revision,
      proposed: yield* parseInput(projectTheme, JSON.parse(draft.document)),
      saved: saved.theme,
    };
  });

  /** A proposed theme and the one it changes, for the person it is for. */
  const readTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { agentId, proposed, saved } = yield* openTheme(projectId, draftId);

    return {
      agent: findApprovedAgent(agentId)?.name ?? agentId,
      proposed,
      saved,
    };
  });

  /** What a draft is of, for the agent that made it and wants to save it. */
  const kindOf = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    const { agent } = execution;

    if (!agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [draft] = yield* query(() =>
      db
        .select({ kind: draftChanges.kind })
        .from(drafts)
        .innerJoin(draftChanges, eq(draftChanges.draftId, drafts.id))
        .where(
          and(
            eq(drafts.id, draftId),
            eq(drafts.agentId, agent.id),
            openDrafts(actor.id, projectId),
            inArray(draftChanges.kind, ['app', 'edits', 'theme']),
          ),
        ),
    );

    return draft?.kind;
  });

  /** Lets an agent save the theme it proposed, where the person allows that. */
  const applyTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    { allowed, record }: Applying,
  ) {
    const actor = yield* Actor;
    const { revision, proposed, saved } = yield* openTheme(projectId, draftId);
    const changes = themeChanges({ proposed, saved });
    const names = changes.map(changeName);

    yield* themes.saveTheme(
      projectId,
      revision,
      acceptChanges(saved, changes),
      {
        // The person can discard it in the meantime.
        allowed: sql`${allowed} AND EXISTS (SELECT 1 FROM ${drafts} WHERE ${drafts.id} = ${draftId} AND ${openDrafts(actor.id, projectId)})`,
        statements: [
          ...closeDraft(
            db,
            closingIn(execution, draftId, 'accepted', new Date()),
          ),
          db.delete(drafts).where(eq(drafts.id, draftId)),
          ...record({
            kind: 'theme',
            resourceId: projectId,
            name: null,
            parts: names,
          }),
        ],
      },
    );

    return { saved: names, waiting: [] };
  });

  /**
   * Saves what a person made of a theme that an agent proposed, which can be
   * only some of it. Once that is gone or outdated, it is a save like any other.
   */
  const acceptTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    revision: number,
    theme: unknown,
  ) {
    const actor = yield* Actor;

    if (execution.agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [draft] = yield* query(() =>
      db
        .select({ id: drafts.id })
        .from(drafts)
        .innerJoin(
          draftChanges,
          and(
            eq(draftChanges.draftId, drafts.id),
            eq(draftChanges.kind, 'theme'),
            eq(draftChanges.revision, revision),
          ),
        )
        .where(and(eq(drafts.id, draftId), openDrafts(actor.id, projectId))),
    );

    return yield* themes.saveTheme(projectId, revision, theme, {
      statements: draft
        ? [
            ...closeDraft(
              db,
              closingIn(execution, draftId, 'accepted', new Date()),
            ),
            db.delete(drafts).where(eq(drafts.id, draftId)),
          ]
        : [],
    });
  });

  /** The newest theme proposed to the person in this project, by its ID. */
  const latestTheme = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    yield* applicationsService.requireApplication(projectId, 'theme.edit');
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
    const access = yield* checkpoint.listAccess();
    const rows = yield* query(() =>
      db
        .select({
          id: drafts.id,
          change: draftChanges.kind,
          name: draftedAppName,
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
            // All of them first, so the index skips an app's pages and items.
            inArray(draftChanges.kind, ['app', 'edits', 'theme']),
            or(
              ne(draftChanges.kind, 'theme'),
              sql`EXISTS (SELECT 1 FROM ${projectThemes} WHERE ${projectThemes.applicationId} = ${drafts.applicationId} AND ${projectThemes.revision} = ${draftChanges.revision})`,
            ),
          ),
        )
        .where(
          and(
            eq(drafts.ownerId, actor.id),
            gt(drafts.expiresAt, new Date(now)),
          ),
        )
        .orderBy(desc(drafts.createdAt), desc(sql`${drafts}.rowid`)),
    );

    const open = rows.flatMap(({ change, ...row }) => {
      const kind = z.enum(['app', 'edits', 'theme']).parse(change);

      return access.get(row.projectId)?.can(agentChangeActions[kind])
        ? { ...row, change: kind }
        : [];
    });

    return open.map(({ agentId, createdAt, expiresAt, change, ...row }) => {
      const updatedAt = draftChangedAt(expiresAt).getTime();

      return {
        ...row,
        change,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        createdAt: createdAt.getTime(),
        updatedAt,
        // A theme is proposed in one go, and the rest is built bit by bit.
        working: change !== 'theme' && now - updatedAt < workingFor,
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
      'theme.edit',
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

    yield* commit(isInProject(actor.id, projectId), [
      ...closeDraft(db, closingIn(execution, draftId, 'discarded', new Date())),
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
    kindOf,
    applyTheme,
    acceptTheme,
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
