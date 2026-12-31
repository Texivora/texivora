import { type SQL, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import type { Database } from './database';

export type CommitSteps = Database['Service']['commitSteps'];
type Held = {
  authorized: SQL;
  steps: Parameters<CommitSteps>[1];
  after: Parameters<CommitSteps>[2];
  resolve: (rows: unknown[]) => void;
  reject: (error: unknown) => void;
};

/**
 * Holds what several actions of plugins write, to save all of it at once or
 * none. Each action waits in its `commit` until then, so nothing can use what
 * it gives before that.
 */
export function holdCommits(database: Database['Service']) {
  const held: Held[] = [];
  let isHolding = true;
  let dropped: { error: unknown } | undefined;

  let onHeld = () => {};

  const commitSteps = ((authorized, steps, after) =>
    Effect.suspend(() => {
      // Also when an action tries again, as nothing may be saved any more.
      if (dropped) {
        return Effect.fail(dropped.error);
      }

      return isHolding
        ? Effect.tryPromise({
            try: () =>
              new Promise<unknown[]>((resolve, reject) => {
                held.push({ authorized, steps, after, resolve, reject });
                onHeld();
              }),
            // It is the error that the changes together failed with.
            catch: (cause) => cause,
          })
        : // Whatever an action still writes after that is its own.
          database.commitSteps(authorized, steps, after);
    })) as CommitSteps;

  function drop(error: unknown) {
    isHolding = false;
    dropped = { error };

    for (const { reject } of held) {
      reject(error);
    }
  }

  const save = Effect.suspend(() => {
    isHolding = false;

    if (held.length === 0) {
      return Effect.void;
    }

    return database
      .commitSteps(
        sql.join(
          held.map(({ authorized }) => sql`(${authorized})`),
          sql` AND `,
        ),
        held.flatMap(({ steps }) => steps),
        held.flatMap(({ after }) => after),
      )
      .pipe(
        Effect.map((rows) => {
          let start = 0;

          for (const { steps, resolve } of held) {
            resolve(rows.slice(start, start + steps.length));
            start += steps.length;
          }
        }),
        Effect.tapError((error) => Effect.sync(() => drop(error))),
      );
  });

  return {
    commitSteps,
    /** Until the next action waits to be saved. */
    nextHeld: () =>
      new Promise<void>((resolve) => {
        onHeld = resolve;
      }),
    save,
    drop,
  };
}
