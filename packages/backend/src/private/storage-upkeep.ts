import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import type { Operation } from '../operations/schema';
import { AgentTools } from '../services/agent-tools';
import { DraftImages } from '../services/draft-images';
import { PluginServers } from '../services/plugin-servers';
import {
  type BackendEnvironment,
  type BackendServices,
  createServices,
} from './services';

/** Runs something that nobody asked for, on a schedule. */
async function tend<A, E>(
  environment: BackendEnvironment,
  operation: Operation,
  work: Effect.Effect<A, E, BackendServices>,
) {
  const id = crypto.randomUUID();

  await Effect.runPromise(
    work.pipe(
      Effect.provide(
        createServices(environment, {
          id,
          headers: new Headers(),
          logger: createOperationLogger(id, operation, {
            minimumLevel: environment.LOG_LEVEL,
          }),
        }),
      ),
    ),
  );
}

/** Deletes expired drafts, and the files of drafts that are gone. */
export function clearDrafts(environment: BackendEnvironment) {
  return tend(
    environment,
    'app_drafts.clear',
    DraftImages.use((service) => service.clearDrafts()),
  );
}

/** Deletes what agents asked for, and nobody decided about in time. */
export function clearWaitingCalls(environment: BackendEnvironment) {
  return tend(
    environment,
    'agent_tools.clear',
    AgentTools.use((service) => service.clearWaiting()),
  );
}

/** Deletes files that were uploaded for a plugin, and that nothing used. */
export function clearUploads(environment: BackendEnvironment) {
  return tend(
    environment,
    'plugin_uploads.clear',
    PluginServers.use((service) => service.clearUploads()),
  );
}
