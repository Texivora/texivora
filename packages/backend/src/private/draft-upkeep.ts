import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { DraftImages } from '../services/draft-images';
import { type BackendEnvironment, createServices } from './services';

/** Deletes expired drafts, and the files of drafts that are gone. */
export async function clearDrafts(environment: BackendEnvironment) {
  const id = crypto.randomUUID();

  await Effect.runPromise(
    DraftImages.use((service) => service.clearDrafts()).pipe(
      Effect.provide(
        createServices(environment, {
          id,
          headers: new Headers(),
          logger: createOperationLogger(id, 'app_drafts.clear', {
            minimumLevel: environment.LOG_LEVEL,
          }),
        }),
      ),
    ),
  );
}
