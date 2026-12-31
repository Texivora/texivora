import { projectPlugins } from '@texivora/database/schema';
import type { CapabilityRef, ExecutionHost } from '@texivora/plugin-sdk';
import { isSamePlugin, resolveCapability } from '@texivora/plugin-sdk';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { z } from 'zod';
import type { Database } from './database';
import type { IncludedServer } from './included-servers';
import { pluginStorage } from './plugin-storage';

/** Those of these plugins that a project has, with what each is installed as. */
export const installedIn = Effect.fnUntraced(function* (
  { db, query }: Database['Service'],
  servers: readonly IncludedServer[],
  projectId: string,
) {
  const installable = servers.filter(({ isBuiltIn }) => !isBuiltIn);
  const rows =
    installable.length === 0
      ? []
      : yield* query(() =>
          db
            .select({
              id: projectPlugins.id,
              pluginId: projectPlugins.pluginId,
            })
            .from(projectPlugins)
            .where(
              and(
                eq(projectPlugins.applicationId, projectId),
                inArray(
                  projectPlugins.pluginId,
                  installable.map(({ id }) => id),
                ),
                sql`NOT EXISTS (SELECT 1 FROM plugin_installations WHERE id = ${projectPlugins.id} AND enabled = 0)`,
              ),
            ),
        );

  return servers.flatMap((server) => {
    if (server.isBuiltIn) {
      return [{ server, installationId: server.id }];
    }

    const row = rows.find(({ pluginId }) => pluginId === server.id);

    return row ? [{ server, installationId: row.id }] : [];
  });
});

/** Whether a request to a plugin is one that can change what it keeps. */
export function isAction(request: unknown) {
  return z.object({ kind: z.literal('action') }).safeParse(request).success;
}

type Question = {
  /** The query that a plugin put in a placeholder of the core. */
  answeredBy: CapabilityRef;
  input: unknown;
  scope: {
    workspaceId: string;
    applicationId?: string;
    installationId: string;
  };
  actorId: string;
  executionId: string;
  /** Without it, the plugin can't use others for its answer. */
  usePlugin?: ExecutionHost<Record<string, never>>['usePlugin'];
};

/**
 * Asks a plugin what it said that one of its queries answers. The core asks,
 * and not the person, so nobody's permission counts, and it can only read.
 */
export async function askPlugin(
  database: Database['Service'],
  { plugin, server, tables }: IncludedServer,
  { answeredBy, input, scope, actorId, executionId, usePlugin }: Question,
) {
  const { owner, name } = resolveCapability(plugin, answeredBy);

  // It could name a query of another plugin, which has not said that it
  // answers this.
  if (!isSamePlugin(owner, plugin)) {
    throw new Error('A plugin answers with a query of its own.');
  }

  return server.execute(
    { kind: 'query', name, input },
    {
      context: { executionId, actor: { id: actorId }, scope },
      authorize: async () => true,
      ...(usePlugin && { usePlugin }),
      storage: () =>
        pluginStorage(database, { tables, scope, authorized: sql`0` }),
    },
  );
}
