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

export const appearance = {
  get: define.member('appearance.read').run(() =>
    Effect.gen(function* () {
      const actor = yield* Actor;
      const { db, query } = yield* Database;
      const [value] = yield* query(() =>
        db
          .select({ iconShape: userAppearance.iconShape })
          .from(userAppearance)
          .where(eq(userAppearance.userId, actor.id)),
      );

      return value ?? defaultAppearance;
    }),
  ),
  save: define
    .member('appearance.save')
    .input(appearanceInput.strict())
    .run((value) =>
      Effect.gen(function* () {
        const actor = yield* Actor;
        const execution = yield* Execution;
        const { db, commit } = yield* Database;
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
