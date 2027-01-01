import { decidesAccess, givesTools } from '@texivora/core-plugin/features';
import {
  auditEvents,
  draftChanges,
  drafts,
  projectAssets,
  projectParts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  PageEditError,
  PluginRefusedError,
} from '@texivora/kernel';
import { and, count, eq, isNull, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import type { Applying } from './agent-access';
import { Checkpoint } from './checkpoint';
import { type Closing, closeActions } from './closed-drafts';
import { Database } from './database';
import { openAppDrafts } from './draft-records';
import {
  changeOf,
  changeUnchanged,
  countChange,
  type Draft,
  DraftStore,
  refuse,
  roomInDraft,
} from './draft-store';
import type { Holding } from './held-commits';
import { type IncludedServer, IncludedServers } from './included-servers';
import { parseInput } from './input';
import { shownInput } from './plugin-input';
import {
  describeSchema,
  listOffers,
  type OfferKind,
  offeredBy,
} from './plugin-offers';
import { installedIn } from './plugin-questions';
import { PluginServers } from './plugin-servers';

/** How many actions one draft can have. */
const maximumActions = 20;
/** The longest input that a draft keeps, as JSON. */
const maximumInput = 100_000;
/** How long to wait before a person can replace an unanswered attempt. */
const longestRun = 5 * 60 * 1000;

export const draftedAction = z.strictObject({
  /** What the action is called, as the plugin says it. */
  name: z.string(),
  pluginId: z.string(),
  action: z.string(),
  input: z.unknown(),
  /** How often the plugin had changed something in the project by then. */
  seen: z.int().nonnegative(),
  /** When it was accepted, while nobody knows yet whether it was done. */
  startedAt: z.int().optional(),
});

export type DraftedAction = z.infer<typeof draftedAction> & {
  id: string;
  revision: number;
  /** How often the plugin has changed something in the project by now. */
  writes: number;
};

/**
 * Whether the plugin changed something since, which this could replace. One that
 * was cut off can have changed something itself.
 */
export function isOutdated({ seen, writes, startedAt }: DraftedAction) {
  return writes !== seen || startedAt !== undefined;
}

/**
 * Agents send an empty object where there is nothing to say, which a plugin
 * would refuse for something that takes no input.
 */
function givenInput(takesInput: boolean, input: unknown) {
  return !takesInput && z.strictObject({}).safeParse(input).success
    ? undefined
    : input;
}

/** Why an action was not done, for the person who accepted it. */
function reasonOf(error: unknown) {
  if (error instanceof AccessDeniedError) {
    return 'You are not allowed to do this.';
  }

  return error instanceof PluginRefusedError || error instanceof PageEditError
    ? error.message
    : 'The plugin could not do this. Try again.';
}

/**
 * Whether agents can use a plugin. Who can do what, and which tools agents
 * have, is only for people.
 */
function isForAgents({ plugin }: IncludedServer) {
  return !decidesAccess(plugin) && !givesTools(plugin);
}

/**
 * What agents can do with plugins. A plugin defines its queries and actions
 * once, for people and agents alike, so nothing here knows any of them. An
 * agent reads at once. What it wants to change waits in a draft.
 */
const makeDraftActions = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const store = yield* DraftStore;
  const pluginServers = yield* PluginServers;
  const servers = (yield* IncludedServers).filter(isForAgents);
  const { db, query, commit } = database;

  /** What the project's plugins let this person do. */
  const list = Effect.fnUntraced(function* (projectId: string) {
    yield* store.scope(projectId);
    const plugins = yield* listOffers(
      { database, checkpoint, servers },
      projectId,
    );

    return plugins
      .filter(({ offers }) => offers.length > 0)
      .map(({ server, offers }) => {
        const [queries, actions] = (['query', 'action'] as const).map((kind) =>
          offers
            .filter((offer) => offer.kind === kind)
            .map(({ name, label, input = {} }) => ({ name, label, input })),
        );

        return {
          pluginId: server.id,
          name: server.plugin.name,
          description: server.plugin.about?.description,
          queries: queries!,
          actions: actions!,
        };
      });
  });

  /** A query or an action, if the project has it and the person can use it. */
  const find = Effect.fnUntraced(function* (
    projectId: string,
    kind: OfferKind,
    { pluginId, name }: { pluginId: string; name: string },
  ) {
    yield* store.scope(projectId);
    const [found] = yield* installedIn(
      database,
      servers.filter(({ id }) => id === pluginId),
      projectId,
    );
    const offered =
      found && offeredBy(found.server, kind).find(([key]) => key === name)?.[1];

    if (!found || !offered) {
      return yield* refuse(
        'The project has no such plugin, or the plugin has nothing with this name. list_plugin_actions has what there is.',
      );
    }

    if (
      !(yield* checkpoint.allows(projectId, `${found.server.name}.${name}`))
    ) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return { ...offered, plugin: found.server.plugin.name };
  });

  /** Reads something from a plugin, which can't change anything. */
  const ask = Effect.fnUntraced(function* (
    projectId: string,
    {
      pluginId,
      query: name,
      input,
    }: {
      pluginId: string;
      query: string;
      input?: unknown;
    },
  ) {
    const offered = yield* find(projectId, 'query', { pluginId, name });

    return yield* pluginServers.run(projectId, pluginId, {
      kind: 'query',
      name,
      input: givenInput(offered.input !== undefined, input),
    });
  });

  /**
   * How often a plugin changed something in the project, as the audit says.
   * Only the plugin knows what an action replaces, so any change counts.
   */
  const countWrites = Effect.fnUntraced(function* (projectId: string) {
    const { project } = yield* store.scope(projectId);
    const rows = yield* query(() =>
      db
        .select({ operation: auditEvents.operation, times: count() })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.workspaceId, project.workspaceId),
            eq(auditEvents.applicationId, projectId),
          ),
        )
        .groupBy(auditEvents.operation),
    );

    return (pluginId: string) => {
      const name = servers.find(({ id }) => id === pluginId)?.name;

      return rows
        .filter(({ operation }) => operation.startsWith(`${name}.`))
        .reduce((total, { times }) => total + times, 0);
    };
  });

  /** Puts an action in a draft, to be done once the person accepts it. */
  const add = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    {
      pluginId,
      action,
      input,
    }: {
      pluginId: string;
      action: string;
      input?: unknown;
    },
  ) {
    yield* store.requireAgent;
    const offered = yield* find(projectId, 'action', {
      pluginId,
      name: action,
    });
    const checked = yield* Effect.promise(async () =>
      offered.input?.['~standard'].validate(input),
    );

    if (checked?.issues) {
      const [issue] = checked.issues;
      const path = issue?.path
        ?.map((part) => (typeof part === 'object' ? part.key : part))
        .join('.');

      return yield* refuse(
        `The input does not fit${path ? ` at ${path}` : ''}: ${issue?.message}`,
      );
    }

    if (JSON.stringify(input ?? null).length > maximumInput) {
      return yield* refuse('The input is too long for a draft.');
    }

    return yield* store.retried(
      Effect.gen(function* () {
        const draft = yield* store.readDraft(projectId, draftId);

        if (draft.actions.length >= maximumActions) {
          return yield* refuse(
            `A draft can have up to ${maximumActions} actions of plugins.`,
          );
        }

        const id = crypto.randomUUID();
        const writesOf = yield* countWrites(projectId);
        const document: z.infer<typeof draftedAction> = {
          name: offered.label,
          pluginId,
          action,
          input: givenInput(offered.input !== undefined, input),
          seen: writesOf(pluginId),
        };
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'action', id, document },
          roomInDraft(draftId, 'action', maximumActions),
        );

        return { id, name: offered.label };
      }),
    );
  });

  /** The actions that wait in a draft, in the order they will be done in. */
  const read = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const rows = yield* store.readDocuments(draftId, ['action']);

    if (rows.length === 0) {
      return [];
    }

    const writesOf = yield* countWrites(projectId);

    return yield* Effect.forEach(rows, ({ id, revision, document }) =>
      parseInput(draftedAction, JSON.parse(document)).pipe(
        Effect.map(
          (change): DraftedAction => ({
            ...change,
            id,
            revision,
            writes: writesOf(change.pluginId),
          }),
        ),
      ),
    );
  });

  /** What each action would do, in words, for the person who decides. */
  const describe = Effect.fnUntraced(function* (
    projectId: string,
    /** What only the draft has that a value can stand for. */
    own: readonly { id: string; name: string }[],
    actions: readonly DraftedAction[],
  ) {
    if (actions.length === 0) {
      return [];
    }

    const inputs = JSON.stringify(actions.map(({ input }) => input ?? null));
    const saved = yield* query(() =>
      db
        .select({ id: projectAssets.id, name: projectAssets.name })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            isNull(projectAssets.deletedAt),
            sql`instr(${inputs}, ${projectAssets.id}) > 0`,
          ),
        ),
    );
    const apps = yield* query(() =>
      db
        .select({ id: projectParts.id, name: projectParts.name })
        .from(projectParts)
        .where(eq(projectParts.applicationId, projectId)),
    );
    // An app can have the ID of its project, but no image has that of an app.
    const names = new Map(
      [...saved, ...apps, ...own].map(({ id, name }) => [id, name] as const),
    );

    return actions.map((drafted) => {
      const { id, name, pluginId, action, input } = drafted;
      const server = servers.find((item) => item.id === pluginId);
      const schema =
        server &&
        offeredBy(server, 'action').find(([key]) => key === action)?.[1];

      return {
        id,
        name,
        plugin: server?.plugin.name ?? pluginId,
        /** No page of the draft shows what it does. */
        file: undefined,
        before: {
          changedSince: isOutdated(drafted),
          /** Whether it was accepted before, and cut off. */
          wasStarted: drafted.startedAt !== undefined,
        },
        values: shownInput(
          input,
          schema && (describeSchema(schema.input, 'input') ?? {}),
          names,
        ),
      };
    });
  });

  /** Writes to a draft that is still open, for the person or their agent. */
  const change = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    guard: SQL,
    statements: readonly BatchItem<'sqlite'>[],
  ) {
    const actor = yield* Actor;
    const { authorized } = yield* store.scope(projectId);

    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${guard}`,
      [countChange(db, draftId), ...statements],
    );
  });

  /**
   * Does what was accepted, one after the other, the way the plugin does it
   * for people. Each stays in the draft until it is done, so that one that is
   * cut off is not lost. If a person replaces an attempt, it loses permission
   * to write. A draft that then has nothing left is deleted.
   */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    { id: draftId, app }: Pick<Draft, 'id' | 'app'>,
    actions: readonly DraftedAction[],
    closing: Closing,
    applying?: Applying,
  ) {
    const failed: { id: string; name: string; why: string }[] = [];

    for (const action of actions) {
      const { id, revision, writes: _, startedAt, ...document } = action;

      if (startedAt !== undefined && Date.now() - startedAt < longestRun) {
        failed.push({
          id,
          name: document.name,
          why: 'It was started a moment ago and may still be running. Try again in a few minutes.',
        });
        continue;
      }

      const ofAction = changeOf(draftId, 'action', id);
      const started = { id, revision: revision + 1 };
      const isStarted = changeUnchanged(draftId, 'action', started);
      const allowed = sql`${isStarted} AND ${applying?.allowed ?? sql`TRUE`}`;
      yield* change(
        projectId,
        draftId,
        sql`${changeUnchanged(draftId, 'action', { id, revision })} AND ${applying?.allowed ?? sql`TRUE`}`,
        [
          db
            .update(draftChanges)
            .set({
              revision: started.revision,
              document: JSON.stringify({ ...document, startedAt: Date.now() }),
            })
            .where(ofAction),
        ],
      ).pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new AppDraftError({ reason: 'changed' })),
        ),
      );

      let wrote = false;
      const holding: Holding = {
        commitStepsOf: () => (authorized, steps, after) =>
          database
            .commitSteps(sql`(${authorized}) AND (${allowed})`, steps, after)
            .pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  wrote = true;
                }),
              ),
            ),
        isChanging: () => false,
        keepFile: (keep) =>
          query(() =>
            db.all<{ allowed: number }>(sql`SELECT (${allowed}) AS allowed`),
          ).pipe(
            Effect.flatMap(([result]) =>
              result?.allowed
                ? keep
                : Effect.fail(new AppDraftError({ reason: 'changed' })),
            ),
          ),
      };

      const why = yield* find(projectId, 'action', {
        pluginId: document.pluginId,
        name: document.action,
      }).pipe(
        Effect.andThen(
          pluginServers.run(
            projectId,
            document.pluginId,
            { kind: 'action', name: document.action, input: document.input },
            holding,
          ),
        ),
        Effect.match({
          onSuccess: () => undefined,
          onFailure: reasonOf,
        }),
      );

      if (why !== undefined) {
        failed.push({ id, name: document.name, why });
      }

      if (why === undefined) {
        yield* change(projectId, draftId, allowed, [
          db.delete(draftChanges).where(ofAction),
          ...closeActions(db, closing, [action]),
        ]);
      } else if (!wrote && startedAt === undefined) {
        yield* change(projectId, draftId, isStarted, [
          db
            .update(draftChanges)
            .set({ document: JSON.stringify(document) })
            .where(ofAction),
        ]);
      }
    }

    const did = actions.filter(
      ({ id }) => !failed.some((item) => item.id === id),
    );
    const done = did.map(({ name }) => name);
    yield* change(projectId, draftId, sql`TRUE`, [
      db
        .delete(drafts)
        .where(
          and(
            eq(drafts.id, draftId),
            sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind <> 'edits')`,
          ),
        ),
      ...(applying && done.length > 0
        ? applying.record({
            kind: 'edits',
            resourceId: app.id,
            name: app.name,
            parts: done,
          })
        : []),
    ]);

    return { done, failed };
  });

  return { list, ask, add, read, describe, run };
});

export class DraftActions extends Context.Service<DraftActions>()(
  '@texivora/backend/DraftActions',
  { make: makeDraftActions },
) {
  static layer = Layer.effect(DraftActions, DraftActions.make).pipe(
    Layer.provide(PluginServers.layer),
  );
}
