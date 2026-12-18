import {
  userAppearance,
  userAppearanceEvents,
} from '@texivora/database/schema';
import { appearanceInput, defaultAppearance } from '@texivora/kernel';
import { eq, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Actor } from '../../services/actor';
import { Database } from '../../services/database';
import { Execution } from '../../services/execution';
import { define } from './define';

const readAppearance = Effect.gen(function* () {
  const actor = yield* Actor;
  const { db, query } = yield* Database;
  const [value] = yield* query(() =>
    db
      .select({
        iconShape: userAppearance.iconShape,
        canvasView: userAppearance.canvasView,
        linkTarget: userAppearance.linkTarget,
        autosave: userAppearance.autosave,
      })
      .from(userAppearance)
      .where(eq(userAppearance.userId, actor.id)),
  );

  return value ?? defaultAppearance;
});

export const appearance = {
  get: define.member('appearance.read').run(() => readAppearance),
  // Each setting saves on its own, keeping the others as they are.
  save: define
    .member('appearance.save')
    .input(appearanceInput.partial().strict())
    .run((changes) =>
      Effect.gen(function* () {
        const actor = yield* Actor;
        const execution = yield* Execution;
        const { db, commit } = yield* Database;
        const current = yield* readAppearance;
        const value = {
          iconShape: changes.iconShape ?? current.iconShape,
          canvasView: changes.canvasView ?? current.canvasView,
          linkTarget: changes.linkTarget ?? current.linkTarget,
          autosave: changes.autosave ?? current.autosave,
        };
        yield* commit(sql`1`, [
          db
            .insert(userAppearance)
            .values({ userId: actor.id, ...value })
            .onConflictDoUpdate({ target: userAppearance.userId, set: value }),
          db.insert(userAppearanceEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            executionId: execution.id,
          }),
        ]);

        return value;
      }),
    ),
};
