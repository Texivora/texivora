import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { Plugins } from '../services/plugins';
import { type BackendEnvironment, createServices } from './services';

/** Goes on with plugin installs that stopped, even when no browser is open. */
export async function resumePluginInstalls(environment: BackendEnvironment) {
  const id = crypto.randomUUID();

  await Effect.runPromise(
    Plugins.use((service) => service.resumeInstalls()).pipe(
      Effect.provide(
        createServices(environment, {
          id,
          headers: new Headers(),
          logger: createOperationLogger(id, 'project_plugin.install', {
            minimumLevel: environment.LOG_LEVEL,
          }),
        }),
      ),
    ),
  );
}
