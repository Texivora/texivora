import {
  createDatabase,
  type Database as DatabaseClient,
} from '@texivora/database';
import { mutationChecks } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { eq, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { DatabaseError } from '../errors';

type Statements = readonly [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]];

function isDenied(cause: unknown) {
  return (
    cause instanceof Error &&
    `${cause.message} ${cause.cause instanceof Error ? cause.cause.message : ''}`.includes(
      'mutation_authorized',
    )
  );
}

function makeDatabase(db: DatabaseClient) {
  return {
    db,
    query: <A>(evaluate: () => PromiseLike<A>) =>
      Effect.tryPromise({
        try: async () => evaluate(),
        catch: (cause) => new DatabaseError(undefined, { cause }),
      }),
    // Permission, changes and audit records succeed or fail together.
    commit: <T extends Statements>(authorized: SQL, statements: T) =>
      Effect.tryPromise({
        try: async () => {
          const id = crypto.randomUUID();

          return db.batch([
            db.insert(mutationChecks).values({ id, allowed: authorized }),
            ...statements,
            db.delete(mutationChecks).where(eq(mutationChecks.id, id)),
          ]);
        },
        catch: (cause) =>
          isDenied(cause)
            ? new AccessDeniedError(undefined)
            : new DatabaseError(undefined, { cause }),
      }),
  };
}

export class Database extends Context.Service<
  Database,
  ReturnType<typeof makeDatabase>
>()('@texivora/backend/Database') {
  static layer(binding: D1Database) {
    return Layer.sync(Database, () => makeDatabase(createDatabase(binding).db));
  }
}
