import { Context, Effect, Layer } from 'effect';
import { Execution } from './execution';
import { Storage } from './storage';

export type StoredImage = { bytes: Uint8Array; contentType: string };

const makeStoredImages = Effect.gen(function* () {
  const storage = yield* Storage;
  const { logger } = yield* Execution;

  function remove(
    key: string,
    event: 'workspace_image.cleanup_failed' | 'application_icon.cleanup_failed',
  ) {
    return storage
      .remove(key)
      .pipe(
        Effect.catchCause(() => Effect.sync(() => logger.diagnostic(event))),
      );
  }

  // Saves the new object first, so a failed change never loses the old one.
  const replace = Effect.fnUntraced(function* <E, R>(options: {
    prefix: string;
    image: StoredImage | null;
    cleanupEvent:
      | 'workspace_image.cleanup_failed'
      | 'application_icon.cleanup_failed';
    commit: (key: string | null) => Effect.Effect<string | null, E, R>;
  }) {
    const key = options.image
      ? `${options.prefix}/${crypto.randomUUID()}`
      : null;
    const save = Effect.gen(function* () {
      if (key && options.image) {
        yield* storage.put(key, options.image.bytes, options.image.contentType);
      }

      return yield* options.commit(key);
    });
    const previousKey = yield* save.pipe(
      Effect.onError(() =>
        key ? remove(key, options.cleanupEvent) : Effect.void,
      ),
    );

    if (previousKey) {
      yield* remove(previousKey, options.cleanupEvent);
    }
  });

  return { replace, get: storage.get };
});

export class StoredImages extends Context.Service<StoredImages>()(
  '@texivora/backend/StoredImages',
  { make: makeStoredImages },
) {
  static layer = Layer.effect(StoredImages, StoredImages.make);
}
