import { auditEvents, draftChanges, drafts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  projectTheme,
  ThemeProposalError,
} from '@texivora/kernel';
import { checkProposal } from '@texivora/theme-import/proposal';
import { and, desc, eq, gt, lte, notInArray, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import {
  agentAddress,
  agentSetups,
  findApprovedAgent,
  themePrompt,
} from '../agents/approved';
import { Config } from '../config/config';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';
import { Themes } from './themes';

/** How long a draft waits for the person it is for. */
const lifetime = 7 * 24 * 60 * 60 * 1000;
/** How many drafts one person keeps in a project. The oldest go first. */
const maximumDrafts = 20;

/**
 * Work an agent proposes. A draft is apart from what is saved and remembers the
 * revision it started from, so it changes nothing by itself and never replaces
 * newer work.
 */
const makeDrafts = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const themes = yield* Themes;
  const execution = yield* Execution;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  /** What an agent should know about a theme before it proposes it. */
  const checkTheme = Effect.fnUntraced(function* (
    projectId: string,
    input: unknown,
  ) {
    yield* applications.requireApplication(projectId, 'design');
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

    const project = yield* applications.requireApplication(projectId, 'design');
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
    const expiresAt = new Date(now.getTime() + lifetime);
    const own = and(
      eq(drafts.ownerId, actor.id),
      eq(drafts.applicationId, projectId),
    );

    yield* commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${revision})`,
      [
        db.delete(drafts).where(lte(drafts.expiresAt, now)),
        db.insert(drafts).values({
          id,
          applicationId: projectId,
          ownerId: actor.id,
          agentId: agent.id,
          createdAt: now,
          expiresAt,
        }),
        db.insert(draftChanges).values({
          draftId: id,
          kind: 'theme',
          resourceId: projectId,
          revision,
          document: JSON.stringify(theme),
        }),
        db
          .delete(drafts)
          .where(
            and(
              own,
              notInArray(
                drafts.id,
                db
                  .select({ id: drafts.id })
                  .from(drafts)
                  .where(own)
                  .orderBy(desc(drafts.createdAt), desc(sql`rowid`))
                  .limit(maximumDrafts),
              ),
            ),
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
      expiresAt: expiresAt.toISOString(),
      warnings,
    };
  });

  /** A proposed theme and the one it changes, for the person it is for. */
  const readTheme = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    yield* applications.requireApplication(projectId, 'design');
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
        .where(
          and(
            eq(drafts.id, draftId),
            eq(drafts.ownerId, actor.id),
            eq(drafts.applicationId, projectId),
            gt(drafts.expiresAt, new Date()),
          ),
        ),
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
    yield* applications.requireApplication(projectId, 'design');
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
        .where(
          and(
            eq(drafts.ownerId, actor.id),
            eq(drafts.applicationId, projectId),
            gt(drafts.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(drafts.createdAt), desc(sql`${drafts}.rowid`))
        .limit(1),
    );

    return latest?.id ?? null;
  });

  /**
   * What the person tells their agent to have it propose a theme, and how to
   * connect it. A `latestTheme` other than this one is the answer.
   */
  const askForTheme = Effect.fnUntraced(function* (projectId: string) {
    const latest = yield* latestTheme(projectId);
    const address = agentAddress(origin);

    return {
      prompt: themePrompt(address, projectId),
      setups: agentSetups(address),
      latest,
    };
  });

  return { checkTheme, proposeTheme, readTheme, latestTheme, askForTheme };
});

export class Drafts extends Context.Service<Drafts>()(
  '@texivora/backend/Drafts',
  { make: makeDrafts },
) {
  static layer = Layer.effect(Drafts, Drafts.make);
}
