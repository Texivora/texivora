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

export function createContext(
  executionId = crypto.randomUUID(),
  operation: Operation = 'session.read',
) {
  const logger = createOperationLogger(executionId, operation, {
    minimumLevel: env.LOG_LEVEL,
  });
  const config = parseEnvironment(env);
  const database = createDatabase(config.DATABASE_URL);
  const sendEmail = createMailer(config);
  const auth = betterAuth({
    secret: config.BETTER_AUTH_SECRET,
    baseURL: config.BETTER_AUTH_URL,
    database: drizzleAdapter(database.db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: false,
    },
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true },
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
    baseUrl: config.BETTER_AUTH_URL,
    executionId,
    logger,
  };
}

export async function requireActor(
  context: ReturnType<typeof createContext>,
  headers: Headers,
) {
  const session = await context.auth.api.getSession({ headers });

  if (!session) {
    throw new AuthenticationRequiredError(undefined);
  }

  return session.user;
}
