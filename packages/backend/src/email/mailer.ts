import { Context, Effect, Layer } from 'effect';
import { Config } from '../config/config';
import { EmailDeliveryError } from '../errors';
import { createMailer } from './transport';

const makeMailer = Effect.gen(function* () {
  const send = createMailer(yield* Config);

  return {
    send: (to: string, subject: string, text: string) =>
      Effect.tryPromise({
        try: () => send(to, subject, text),
        catch: (cause) => new EmailDeliveryError(undefined, { cause }),
      }),
  };
});

export class Mailer extends Context.Service<Mailer>()(
  '@texivora/backend/Mailer',
  { make: makeMailer },
) {
  static layer = Layer.effect(Mailer, Mailer.make);
}
