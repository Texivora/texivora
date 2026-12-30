import { decidesAccess } from '@texivora/core-plugin/features';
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
import { type IncludedServer, IncludedServers } from './included-servers';
import { parseInput } from './input';
import { shownInput } from './plugin-input';
import { installedIn } from './plugin-questions';
import { PluginServers } from './plugin-servers';

/** How many actions one draft can have. */
const maximumActions = 20;
/** The longest input that a draft keeps, as JSON. */
const maximumInput = 100_000;

export const draftedAction = z.strictObject({
  /** What the action is called, as the plugin says it. */
  name: z.string(),
  pluginId: z.string(),
  action: z.string(),
  input: z.unknown(),
  /** How often the plugin had changed something in the project by then. */
  seen: z.int().nonnegative(),
});

type Kind = 'query' | 'action';
type Offered = NonNullable<IncludedServer['plugin']['actions']>[string];
export type DraftedAction = z.infer<typeof draftedAction> & {
  id: string;
  revision: number;
  /** How often the plugin has changed something in the project by now. */
  writes: number;
};

/** Whether the plugin changed something since, which this could replace. */
export function isOutdated({ seen, writes }: DraftedAction) {
  return writes !== seen;
}

/** What a plugin has of a kind for people to use, by name. */
function offeredBy({ plugin }: IncludedServer, kind: Kind) {
  const all: Record<string, Offered> =
    (kind === 'query' ? plugin.queries : plugin.actions) ?? {};

  return Object.entries(all).filter(
    ([, { internal, browser }]) => !internal && !browser,
  );
}

/**
 * The JSON Schema of what a query or an action takes. An agent can't use one
 * that JSON has no way to say, such as one that takes bytes.
 */
function describedInput({ input }: Offered) {
  if (!input) {
    return {};
  }

  if (!(input instanceof z.ZodType)) {
    return undefined;
  }

  try {
    const { $schema: _, ...schema } = z.toJSONSchema(input, { io: 'input' });

    return schema;
  } catch {
    return undefined;
  }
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

/** Whether agents can use a plugin. Who can do what is only for people. */
function isForAgents({ plugin }: IncludedServer) {
  return !decidesAccess(plugin);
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
    const installed = yield* installedIn(database, servers, projectId);

    const plugins = yield* Effect.forEach(installed, ({ server }) =>
      Effect.gen(function* () {
        const [queries, actions] = yield* Effect.forEach(
          ['query', 'action'] as const,
          (kind) => allowedOf(projectId, server, kind),
        );

        return {
          pluginId: server.id,
          name: server.plugin.name,
          description: server.plugin.about?.description,
          queries: queries ?? [],
          actions: actions ?? [],
        };
      }),
    );

    return plugins.filter(
      ({ queries, actions }) => queries.length + actions.length > 0,
    );
  });

  const allowedOf = Effect.fnUntraced(function* (
    projectId: string,
    server: IncludedServer,
    kind: Kind,
  ) {
    const described = offeredBy(server, kind).flatMap(([name, offered]) => {
      const input = describedInput(offered);

      return input ? [{ name, label: offered.label, input }] : [];
    });

    return yield* Effect.filter(described, ({ name }) =>
      checkpoint.allows(projectId, `${server.name}.${name}`),
    );
  });

  /** A query or an action, if the project has it and the person can use it. */
  const find = Effect.fnUntraced(function* (
    projectId: string,
    kind: Kind,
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
    yield* find(projectId, 'query', { pluginId, name });

    return yield* pluginServers.run(projectId, pluginId, {
      kind: 'query',
      name,
      input,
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
          input,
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
        before: { changedSince: isOutdated(drafted) },
        values: shownInput(input, schema && describedInput(schema), names),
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
   * for people. Each leaves the draft before it starts, so that nothing is
   * done twice, and comes back with the reason when it can't be done. A draft
   * that then has nothing left is deleted.
   */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    { id: draftId, app }: Pick<Draft, 'id' | 'app'>,
    actions: readonly DraftedAction[],
    closing: Closing,
    applying?: Applying,
  ) {
    const failed: { id: string; name: string; why: string }[] = [];

    for (const { id, revision, writes: _, ...document } of actions) {
      const row = { id, revision };
      yield* change(
        projectId,
        draftId,
        sql`${changeUnchanged(draftId, 'action', row)} AND ${applying?.allowed ?? sql`TRUE`}`,
        [db.delete(draftChanges).where(changeOf(draftId, 'action', id))],
      ).pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new AppDraftError({ reason: 'changed' })),
        ),
      );

      const why = yield* find(projectId, 'action', {
        pluginId: document.pluginId,
        name: document.action,
      }).pipe(
        Effect.andThen(
          pluginServers.run(projectId, document.pluginId, {
            kind: 'action',
            name: document.action,
            input: document.input,
          }),
        ),
        Effect.match({
          onSuccess: () => undefined,
          onFailure: reasonOf,
        }),
      );

      if (why !== undefined) {
        failed.push({ id, name: document.name, why });
        yield* change(projectId, draftId, sql`TRUE`, [
          db.insert(draftChanges).values({
            draftId,
            kind: 'action',
            resourceId: id,
            revision,
            document: JSON.stringify(document),
          }),
        ]);
      }
    }

    const did = actions.filter(
      ({ id }) => !failed.some((item) => item.id === id),
    );
    const done = did.map(({ name }) => name);
    yield* change(projectId, draftId, sql`TRUE`, [
      ...(did.length > 0 ? closeActions(db, closing, did) : []),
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
