import { authRateLimitRules, createAuthPolicy } from './auth-policy';
import { createAuthRateLimitStorage } from './auth-rate-limit';
import { sessionRequestHeaders } from './auth-transport';
import '@tanstack/react-start/server-only';
import { env } from 'cloudflare:workers';
import { createDatabase } from '@texivora/database';
import * as schema from '@texivora/database/schema';
import { AuthenticationRequiredError } from '@texivora/kernel';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createMailer } from './email';
import { parseEnvironment } from './environment';
import { createOperationLogger, type Operation } from './logger';
import { createSignupPolicy } from './signup-policy';

export function createContext(
  executionId = crypto.randomUUID(),
  operation: Operation = 'session.read',
) {
  const logger = createOperationLogger(executionId, operation, {
    minimumLevel: env.LOG_LEVEL,
  });
  const config = parseEnvironment(env);
  const database = createDatabase(env.DB);
  const sendEmail = createMailer(config);
  const auth = betterAuth({
    secret: config.BETTER_AUTH_SECRET,
    ...createAuthPolicy(config.BETTER_AUTH_URL),
    database: drizzleAdapter(database.db, {
      provider: 'sqlite',
      transaction: false,
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: false,
    },
    databaseHooks: createSignupPolicy(database.db, config),
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
      customRules: authRateLimitRules,
      customStorage: createAuthRateLimitStorage(
        database.db,
        config.BETTER_AUTH_SECRET,
      ),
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

  return {
    ...database,
    auth,
    sendEmail,
    authConfig: {
      BETTER_AUTH_URL: config.BETTER_AUTH_URL,
      AUTH_IP_SOURCE: config.AUTH_IP_SOURCE,
    },
    baseUrl: config.BETTER_AUTH_URL,
    executionId,
    logger,
  };
}

export async function requireActor(
  context: ReturnType<typeof createContext>,
  headers: Headers,
) {
  const session = await context.auth.api.getSession({
    headers: sessionRequestHeaders(headers),
  });

  if (!session) {
    throw new AuthenticationRequiredError(undefined);
  }

  return session.user;
}
