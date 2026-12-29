import {
  createDatabase,
  type Database as DatabaseClient,
} from '@texivora/database';
import { mutationChecks } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { eq, type SQL, sql } from 'drizzle-orm';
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

/** A change, with what has to be true right before it. */
interface Step {
  requires?: SQL;
  statement: BatchItem<'sqlite'>;
}

function makeDatabase(db: DatabaseClient) {
  const write = <A>(evaluate: () => Promise<A>) =>
    Effect.tryPromise({
      try: evaluate,
      catch: (cause) =>
        isDenied(cause)
          ? new AccessDeniedError(undefined)
          : new DatabaseError(undefined, { cause }),
    });

  // The rules that this request was checked against, by workspace. The
  // database lives as long as one request.
  const expected = new Map<string, number>();

  /**
   * What the request needs, and that no rule changed since it was checked.
   * Writes ask for it by themselves. A read of what not everyone in a project
   * can see asks for it in its own statement.
   */
  function stillAllowed(authorized: SQL) {
    return sql.join(
      [
        sql`(${authorized})`,
        ...[...expected].map(
          ([workspaceId, revision]) =>
            sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND rules_revision = ${revision})`,
        ),
      ],
      sql` AND `,
    );
  }

  return {
    db,
    stillAllowed,
    /** Stops every later write of the request once a rule changes. */
    expectRules: (workspaceId: string, revision: number) => {
      expected.set(workspaceId, expected.get(workspaceId) ?? revision);
    },
    query: <A>(evaluate: () => PromiseLike<A>) =>
      Effect.tryPromise({
        try: async () => evaluate(),
        catch: (cause) => new DatabaseError(undefined, { cause }),
      }),
    // Permission, changes and audit records succeed or fail together.
    commit: <T extends Statements>(authorized: SQL, statements: T) =>
      write(async () => {
        const id = crypto.randomUUID();

        return db.batch([
          db
            .insert(mutationChecks)
            .values({ id, allowed: stillAllowed(authorized) }),
          ...statements,
          db.delete(mutationChecks).where(eq(mutationChecks.id, id)),
        ]);
      }),
    /** The same for the changes of a plugin, of which it gives the rows. */
    commitSteps: (
      authorized: SQL,
      steps: readonly Step[],
      /** What goes with it, such as its audit record. */
      after: readonly BatchItem<'sqlite'>[],
    ) =>
      write(async () => {
        const id = crypto.randomUUID();
        const results: unknown[] = await db.batch([
          db
            .insert(mutationChecks)
            .values({ id, allowed: stillAllowed(authorized) }),
          ...steps.flatMap(({ requires, statement }) => [
            db
              .update(mutationChecks)
              .set({ allowed: requires ?? sql`1` })
              .where(eq(mutationChecks.id, id)),
            statement,
          ]),
          ...after,
          db.delete(mutationChecks).where(eq(mutationChecks.id, id)),
        ]);

        // The rows of each change come after its check.
        return steps.map((_, index) => results[index * 2 + 2]);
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
