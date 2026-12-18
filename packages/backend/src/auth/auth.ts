import * as schema from '@texivora/database/schema';
import { AuthenticationRequiredError } from '@texivora/kernel';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { Context, Effect, Layer } from 'effect';
import { Config } from '../config/config';
import { createMailer } from '../email/transport';
import { AuthProviderError } from '../errors';
import { Database } from '../services/database';
import { Execution } from '../services/execution';
import {
  closeResetCallback,
  createPasswordReset,
  createResetSessionCheck,
} from './password-reset';
import { authRateLimitRules, createAuthPolicy } from './policy';
import { createAuthRateLimitStorage } from './rate-limit';
import { createSignupPolicy } from './signup-policy';
import { prepareAuthRequest, sessionRequestHeaders } from './transport';

const makeAuth = Effect.gen(function* () {
  const config = yield* Config;
  const { db } = yield* Database;
  const { headers, logger, waitUntil } = yield* Execution;
  const policy = createAuthPolicy(config.BETTER_AUTH_URL);
  const auth = betterAuth({
    secret: config.BETTER_AUTH_SECRET,
    ...policy,
    advanced: {
      ...policy.advanced,
      // Reset emails leave after the response, so how long a request takes
      // does not tell whether the address has an account.
      ...(waitUntil && { backgroundTasks: { handler: waitUntil } }),
    },
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      transaction: false,
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: false,
      ...createPasswordReset({
        db,
        origin: policy.baseURL,
        send: createMailer(config),
        onSent: (sent) => {
          if (!sent) {
            logger.diagnostic('email.delivery_failed', 'error');
          }
        },
        onReset: () => logger.diagnostic('auth.password_reset', 'info'),
      }),
    },
    databaseHooks: {
      ...createSignupPolicy(db, config),
      session: { create: createResetSessionCheck(db) },
    },
    hooks: { before: closeResetCallback },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
      customRules: authRateLimitRules,
      customStorage: createAuthRateLimitStorage(db, config.BETTER_AUTH_SECRET),
    },
    logger: {
      level: 'warn',
      log: (level) => {
        logger.diagnostic(
          'auth.provider_diagnostic',
          level === 'error' ? 'error' : 'warn',
        );
      },
    },
  });

  function attempt<A>(evaluate: () => Promise<A>) {
    return Effect.tryPromise({
      try: evaluate,
      catch: (cause) => new AuthProviderError(undefined, { cause }),
    });
  }

  const currentUser = attempt(() =>
    auth.api.getSession({ headers: sessionRequestHeaders(headers) }),
  ).pipe(
    Effect.map((session) =>
      session
        ? {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
          }
        : null,
    ),
  );
  const requireUser = currentUser.pipe(
    Effect.flatMap((user) =>
      user
        ? Effect.succeed(user)
        : Effect.fail(new AuthenticationRequiredError(undefined)),
    ),
  );

  // Null means the request did not come through a trusted address.
  const handle = Effect.fnUntraced(function* (request: Request) {
    const prepared = prepareAuthRequest(request, config);

    return prepared ? yield* attempt(() => auth.handler(prepared)) : null;
  });

  return { currentUser, requireUser, handle };
});

export class Auth extends Context.Service<Auth>()('@texivora/backend/Auth', {
  make: makeAuth,
}) {
  static layer = Layer.effect(Auth, Auth.make);
}
