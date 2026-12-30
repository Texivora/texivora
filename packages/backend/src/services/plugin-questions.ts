import type { CapabilityRef } from '@texivora/plugin-sdk';
import { isSamePlugin, resolveCapability } from '@texivora/plugin-sdk';
import { sql } from 'drizzle-orm';
import type { Database } from './database';
import type { IncludedServer } from './included-servers';
import { pluginStorage } from './plugin-storage';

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
};

/**
 * Asks a plugin what it said that one of its queries answers. The core asks,
 * and not the person, so nobody's permission counts, and it can only read.
 */
export async function askPlugin(
  database: Database['Service'],
  { plugin, server, tables }: IncludedServer,
  { answeredBy, input, scope, actorId, executionId }: Question,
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
      storage: () =>
        pluginStorage(database, { tables, scope, authorized: sql`0` }),
    },
  );
}
