import { Effect } from 'effect';
import { z } from 'zod';
import { Auth } from '../../auth/auth';
import type { BackendError } from '../../errors';
import { type Operation, parseOperation } from '../../operations/schema';
import { Actor } from '../../services/actor';
import type { BackendServices } from '../services';

function createBuilder<Services>(
  provide: <A>(
    effect: Effect.Effect<A, BackendError, Services>,
  ) => Effect.Effect<A, BackendError, BackendServices>,
) {
  return <O extends Operation>(operation: O) => {
    const name = parseOperation(operation);

    function withInput<S extends z.ZodType>(input: S) {
      return {
        run: <A>(
          run: (input: z.output<S>) => Effect.Effect<A, BackendError, Services>,
        ) => ({
          operation: name,
          input,
          // Suspended so that nothing runs before the session is checked.
          run: (value: z.output<S>) =>
            provide(Effect.suspend(() => run(value))),
        }),
      };
    }

    // Without an input schema, an operation accepts no input.
    return { ...withInput(z.void()), input: withInput };
  };
}

export const define = {
  // Anyone may call it. Its effect cannot use the signed-in user by accident.
  anonymous: createBuilder<BackendServices>((effect) => effect),
  // Runs only with a signed-in user, taken from the session and never from input.
  member: createBuilder<BackendServices | Actor>((effect) =>
    Auth.use((auth) => auth.requireUser).pipe(
      Effect.flatMap((actor) =>
        effect.pipe(Effect.provideService(Actor, actor)),
      ),
    ),
  ),
};
