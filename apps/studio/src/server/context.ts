import '@tanstack/react-start/server-only';

import { createDatabase } from '@management-platform/database';

import * as schema from '@management-platform/database/schema';

import { AuthenticationRequiredError } from '@management-platform/kernel';

import { betterAuth } from 'better-auth';

import { drizzleAdapter } from 'better-auth/adapters/drizzle';

import { env } from 'cloudflare:workers';

import { parseEnvironment } from './environment';

import { createLocalMailer } from './email';

export function createContext() {
  const config = parseEnvironment(env);
  const database = createDatabase(config.DATABASE_URL);
  const sendEmail = createLocalMailer(config.MAILPIT_URL);
  const auth = betterAuth({
    secret: config.BETTER_AUTH_SECRET,
    baseURL: config.BETTER_AUTH_URL,
    database: drizzleAdapter(database.db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 12, requireEmailVerification: false },
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true },
  });

  return { ...database, auth, sendEmail, baseUrl: config.BETTER_AUTH_URL, executionId: crypto.randomUUID() };
}

export async function requireActor(context: ReturnType<typeof createContext>, headers: Headers) {
  const session = await context.auth.api.getSession({ headers });

  if (!session) {
    throw new AuthenticationRequiredError(undefined);
  }

  return session.user;
}
