import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { DomainUpkeep } from '../services/domain-upkeep';
import { type BackendEnvironment, createServices } from './services';

/** Connects and checks the domains that are due, as Studio does by itself. */
export async function tendSiteDomains(environment: BackendEnvironment) {
  const id = crypto.randomUUID();

  await Effect.runPromise(
    DomainUpkeep.use((service) => service.tendDomains()).pipe(
      Effect.provide(
        createServices(environment, {
          id,
          headers: new Headers(),
          logger: createOperationLogger(id, 'site_domain.check', {
            minimumLevel: environment.LOG_LEVEL,
          }),
        }),
      ),
    ),
  );
}
