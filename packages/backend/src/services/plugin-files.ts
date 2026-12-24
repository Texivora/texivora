import { Context, Effect, Layer } from 'effect';
import { StorageError } from '../errors';

/** Reads the files Studio serves for the plugins in its catalog. */
export class PluginFiles extends Context.Service<
  PluginFiles,
  { read: (path: string) => Effect.Effect<unknown, StorageError> }
>()('@texivora/backend/PluginFiles') {
  static layer(assets: Pick<Fetcher, 'fetch'> | undefined) {
    return Layer.succeed(PluginFiles, {
      read: (path) =>
        Effect.tryPromise({
          try: async () => {
            // Only the path matters; the request never leaves the Worker.
            const response = await assets?.fetch(`https://assets.local${path}`);

            if (!response?.ok) {
              throw new Error(`No plugin file at ${path}`);
            }

            return response.json();
          },
          catch: (cause) => new StorageError(undefined, { cause }),
        }),
    });
  }
}
