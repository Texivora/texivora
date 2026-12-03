import { Context, Effect, Layer } from 'effect';
import { ConfigurationError } from '../errors';
import { parseEnvironment } from './environment';

export class Config extends Context.Service<
  Config,
  ReturnType<typeof parseEnvironment>
>()('@texivora/backend/Config') {
  static layer(environment: unknown) {
    return Layer.effect(
      Config,
      Effect.try({
        try: () => parseEnvironment(environment),
        catch: (cause) => new ConfigurationError(undefined, { cause }),
      }),
    );
  }
}
