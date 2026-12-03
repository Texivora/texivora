import type { Effect } from 'effect';
import type { z } from 'zod';
import type { BackendError } from '../../errors';
import type { Operation } from '../../operations/schema';
import type { BackendServices } from '../services';
import { operations } from './index';

type Operations = typeof operations;
export type OperationCategory = keyof Operations;
export type OperationAction<Category extends OperationCategory> =
  keyof Operations[Category];

export type OperationDefinition = {
  operation: Operation;
  input: z.ZodType;
  run: (input: never) => Effect.Effect<unknown, BackendError, BackendServices>;
};
type OperationCall<Definition> = Definition extends {
  input: infer S extends z.ZodType;
  run: (input: never) => Effect.Effect<infer A, infer _E, infer _R>;
}
  ? (input: z.input<S>) => Promise<A>
  : never;
export type OperationCalls = {
  [Category in OperationCategory]: {
    [Action in OperationAction<Category>]: OperationCall<
      Operations[Category][Action]
    >;
  };
};
export type OperationInput<
  Category extends OperationCategory,
  Action extends OperationAction<Category>,
> = Operations[Category][Action] extends { input: infer S extends z.ZodType }
  ? z.input<S>
  : never;

/** Turns each definition into a function: `calls.{category}.{action}(input)`. */
export function createOperationCalls(
  call: (definition: OperationDefinition, input: unknown) => Promise<unknown>,
) {
  function bindCategory(category: Record<string, OperationDefinition>) {
    return Object.fromEntries(
      Object.entries(category).map(([action, definition]) => [
        action,
        (input: unknown) => call(definition, input),
      ]),
    );
  }

  return Object.fromEntries(
    Object.entries(operations).map(([name, category]) => [
      name,
      bindCategory(category),
    ]),
  ) as OperationCalls;
}
