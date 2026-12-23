import { Context, Effect, Layer } from 'effect';
import { ConfigurationError, StorageError } from '../errors';

// Production has no sites bucket until an operator creates one, so the
// binding is optional and publishing reports a configuration error instead.
function makeSiteStorage(bucket: R2Bucket | undefined) {
  function attempt<A>(evaluate: (bucket: R2Bucket) => Promise<A>) {
    if (!bucket) {
      return Effect.fail(new ConfigurationError(undefined));
    }

    return Effect.tryPromise({
      try: () => evaluate(bucket),
      catch: (cause) => new StorageError(undefined, { cause }),
    });
  }

  /** How many objects one delete takes. */
  const deletedAtOnce = 1000;

  return {
    put: (key: string, body: string | Uint8Array, contentType: string) =>
      attempt((sites) =>
        sites.put(key, body, { httpMetadata: { contentType } }),
      ),
    remove: (keys: string[]) =>
      keys.length > 0
        ? attempt(async (sites) => {
            for (let start = 0; start < keys.length; start += deletedAtOnce) {
              await sites.delete(keys.slice(start, start + deletedAtOnce));
            }
          })
        : Effect.succeed(undefined),
    get: (key: string) => attempt((sites) => sites.get(key)),
    /** Every key under a prefix with its body's MD5, following R2's pages. */
    list: (prefix: string) =>
      attempt(async (sites) => {
        const keys = new Map<string, string>();
        let cursor: string | undefined;

        do {
          const page = await sites.list({
            prefix,
            ...(cursor ? { cursor } : {}),
          });

          for (const object of page.objects) {
            keys.set(object.key, object.etag);
          }

          cursor = page.truncated ? page.cursor : undefined;
        } while (cursor);

        return keys;
      }),
    bytes: (key: string) =>
      attempt(async (sites) => {
        const object = await sites.get(key);

        return object ? new Uint8Array(await object.arrayBuffer()) : null;
      }),
  };
}

export class SiteStorage extends Context.Service<
  SiteStorage,
  ReturnType<typeof makeSiteStorage>
>()('@texivora/backend/SiteStorage') {
  static layer(bucket: R2Bucket | undefined) {
    return Layer.sync(SiteStorage, () => makeSiteStorage(bucket));
  }
}
