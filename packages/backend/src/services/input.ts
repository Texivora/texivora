import { Effect } from 'effect';
import type { z } from 'zod';
import { InvalidInputError } from '../errors';

export function parseInput<S extends z.ZodType>(schema: S, input: unknown) {
  return Effect.try({
    try: () => schema.parse(input),
    catch: (cause) => new InvalidInputError(undefined, { cause }),
  });
}
