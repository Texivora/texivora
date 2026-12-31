import { Effect } from 'effect';
import { z } from 'zod';
import type { Checkpoint } from './checkpoint';
import type { Database } from './database';
import type { IncludedServer } from './included-servers';
import { installedIn } from './plugin-questions';

export type OfferKind = 'query' | 'action';
type Offered = NonNullable<IncludedServer['plugin']['actions']>[string];
export type JsonSchema = Record<string, unknown>;

/** What a plugin has of a kind for people to use, by name. */
export function offeredBy({ plugin }: IncludedServer, kind: OfferKind) {
  const all: Record<string, Offered> =
    (kind === 'query' ? plugin.queries : plugin.actions) ?? {};

  return Object.entries(all).filter(
    ([, { internal, browser }]) => !internal && !browser,
  );
}

/** A schema as JSON Schema, or nothing if JSON has no way to say it. */
export function describeSchema(
  schema: unknown,
  io: 'input' | 'output',
): JsonSchema | undefined {
  if (!(schema instanceof z.ZodType)) {
    return undefined;
  }

  try {
    const { $schema: _, ...described } = z.toJSONSchema(schema, { io });

    return described;
  } catch {
    return undefined;
  }
}

/** What the plugins of a project let this person use, and what that takes. */
export const listOffers = Effect.fnUntraced(function* (
  {
    database,
    checkpoint,
    servers,
  }: {
    database: Database['Service'];
    checkpoint: Checkpoint['Service'];
    servers: readonly IncludedServer[];
  },
  projectId: string,
) {
  const installed = yield* installedIn(database, servers, projectId);

  return yield* Effect.forEach(installed, ({ server }) =>
    Effect.gen(function* () {
      const described = (['query', 'action'] as const).flatMap((kind) =>
        offeredBy(server, kind).flatMap(([name, { label, input, output }]) => {
          const taken = describeSchema(input, 'input');
          const given = describeSchema(output, 'output');

          // Nobody could give it what JSON can't say, such as bytes.
          return input && !taken
            ? []
            : [
                {
                  kind,
                  name,
                  label,
                  ...(taken && { input: taken }),
                  ...(given && { output: given }),
                },
              ];
        }),
      );
      const offers = yield* Effect.filter(described, ({ name }) =>
        checkpoint.allows(projectId, `${server.name}.${name}`),
      );

      return { server, offers };
    }),
  );
});
