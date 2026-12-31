import { type SQL, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import type { Database } from './database';

type CommitSteps = Database['Service']['commitSteps'];
type Held = {
  plugin: string;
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
  const files: Effect.Effect<void, unknown>[] = [];
  let isHolding = true;
  let dropped: { error: unknown } | undefined;

  let onHeld = () => {};

  const commitStepsOf = (plugin: string) =>
    ((authorized, steps, after) =>
      Effect.suspend(() => {
        // Also when an action tries again, as nothing may be saved any more.
        if (dropped) {
          return Effect.fail(dropped.error);
        }

        return isHolding
          ? Effect.tryPromise({
              try: () =>
                new Promise<unknown[]>((resolve, reject) => {
                  held.push({
                    plugin,
                    authorized,
                    steps,
                    after,
                    resolve,
                    reject,
                  });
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

  /** Keeps a file only once everything else is about to be saved as well. */
  const keepFile = (keep: Effect.Effect<void, unknown>) =>
    Effect.suspend(() => {
      if (dropped) {
        return Effect.fail(dropped.error);
      }

      if (!isHolding) {
        return keep;
      }

      files.push(keep);

      return Effect.void;
    });

  /** Saves all of it, with what `also` has if that is still true. */
  const save = (also?: Pick<Held, 'authorized' | 'after'>) =>
    Effect.suspend(() => {
      isHolding = false;
      const all = [...held, ...(also ? [{ ...also, steps: [] }] : [])];

      if (all.length === 0) {
        return Effect.all(files, { discard: true });
      }

      return Effect.all(files, { discard: true }).pipe(
        Effect.andThen(
          database.commitSteps(
            sql.join(
              all.map(({ authorized }) => sql`(${authorized})`),
              sql` AND `,
            ),
            all.flatMap(({ steps }) => steps),
            all.flatMap(({ after }) => after),
          ),
        ),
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
    /** What saves the changes of one plugin. */
    commitStepsOf,
    /** Whether something that a plugin changes is not saved yet. */
    isChanging: (plugin: string) =>
      isHolding && held.some((item) => item.plugin === plugin),
    keepFile,
    /** Until the next action waits to be saved. */
    nextHeld: () =>
      new Promise<void>((resolve) => {
        onHeld = resolve;
      }),
    save,
    drop,
  };
}

export type Holding = Pick<
  ReturnType<typeof holdCommits>,
  'commitStepsOf' | 'isChanging' | 'keepFile'
>;
