import { Context, Effect, Layer } from 'effect';
import { StorageError } from '../errors';

/** Where a library image is stored. One in a draft is already there. */
export function assetKey(projectId: string, assetId: string) {
  return `projects/${projectId}/assets/${assetId}`;
}

function makeStorage(bucket: R2Bucket) {
  function attempt<A>(evaluate: () => Promise<A>) {
    return Effect.tryPromise({
      try: evaluate,
      catch: (cause) => new StorageError(undefined, { cause }),
    });
  }

  return {
    get: (key: string) => attempt(() => bucket.get(key)),
    bytes: (key: string) =>
      attempt(async () => {
        const object = await bucket.get(key);

        return object ? new Uint8Array(await object.arrayBuffer()) : null;
      }),
    put: (key: string, bytes: Uint8Array, contentType: string) =>
      attempt(() => bucket.put(key, bytes, { httpMetadata: { contentType } })),
    exists: (key: string) =>
      attempt(async () => (await bucket.head(key)) !== null),
    /** How many files have a key that starts with `prefix`, up to 1,000. */
    count: (prefix: string) =>
      attempt(async () => (await bucket.list({ prefix })).objects.length),
    /** How many files below `prefix` were stored after this time. */
    countNewer: (prefix: string, time: number) =>
      attempt(async () => {
        let amount = 0;
        let cursor: string | undefined;

        do {
          const page = await bucket.list({ prefix, ...(cursor && { cursor }) });
          amount += page.objects.filter(
            ({ uploaded }) => uploaded.getTime() > time,
          ).length;
          cursor = page.truncated ? page.cursor : undefined;
        } while (cursor);

        return amount;
      }),
    /** Removes the files below `prefix` that were stored before this time. */
    removeOlder: (prefix: string, time: number) =>
      attempt(async () => {
        let cursor: string | undefined;

        do {
          const page = await bucket.list({ prefix, ...(cursor && { cursor }) });
          const older = page.objects
            .filter(({ uploaded }) => uploaded.getTime() < time)
            .map(({ key }) => key);

          if (older.length > 0) {
            await bucket.delete(older);
          }

          cursor = page.truncated ? page.cursor : undefined;
        } while (cursor);
      }),
    remove: (key: string | string[]) => attempt(() => bucket.delete(key)),
  };
}

export class Storage extends Context.Service<
  Storage,
  ReturnType<typeof makeStorage>
>()('@texivora/backend/Storage') {
  static layer(bucket: R2Bucket) {
    return Layer.sync(Storage, () => makeStorage(bucket));
  }
}
