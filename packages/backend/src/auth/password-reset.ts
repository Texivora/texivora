import type { Database } from '@texivora/database';
import { account, session } from '@texivora/database/schema';
import type { BetterAuthOptions, GenericEndpointContext } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { and, eq } from 'drizzle-orm';

/** How long a password reset link works, in seconds. */
export const passwordResetLifetime = 60 * 60;

/**
 * How long after a password changes new sign-ins are checked against it,
 * in milliseconds. It covers any sign-in that was already running, with
 * room for clocks that differ between machines.
 */
const recentChangeWindow = 60 * 1000;

/**
 * Studio's page for choosing a new password. The token goes in the
 * fragment, which browsers never send to a server or put in a referrer.
 */
export function passwordResetLink(origin: string, token: string) {
  const link = new URL('/reset-password', origin);
  link.hash = new URLSearchParams({ token }).toString();

  return link.href;
}

/** The email that carries a password reset link. */
export function passwordResetEmail(url: string) {
  return {
    subject: 'Reset your Texivora password',
    text: [
      'Someone asked to reset the password for your Texivora account.',
      '',
      `Choose a new password: ${url}`,
      '',
      'The link works once and expires in an hour. If you did not ask for this, ignore this email and your password stays the same.',
    ].join('\n'),
  };
}

function revokeSessions(db: Database, userId: string) {
  return db.delete(session).where(eq(session.userId, userId));
}

/**
 * Password reset for email accounts. The link is emailed to the account's
 * address, works once within its lifetime, and signs the account out
 * everywhere when it is used.
 */
export function createPasswordReset({
  db,
  origin,
  send,
  onSent,
  onReset,
}: {
  db: Database;
  /** Studio's origin, where the reset page is. */
  origin: string;
  send: (to: string, subject: string, text: string) => Promise<void>;
  /** Told whether an email left; failures are not shown to the requester. */
  onSent: (sent: boolean) => void;
  onReset: () => void;
}) {
  return {
    resetPasswordTokenExpiresIn: passwordResetLifetime,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }) => {
      const email = passwordResetEmail(passwordResetLink(origin, token));

      try {
        await send(user.email, email.subject, email.text);
        onSent(true);
      } catch {
        onSent(false);
      }
    },
    onPasswordReset: async ({ user }) => {
      // Better Auth revokes sessions before it changes the password, so a
      // sign-in can save one in between; this ends those too.
      await revokeSessions(db, user.id);
      onReset();
    },
  } satisfies Partial<NonNullable<BetterAuthOptions['emailAndPassword']>>;
}

/**
 * Better Auth's own reset link opens `/reset-password/:token`, which puts the
 * token in a query string. Studio's links go straight to its page instead,
 * so that route is closed.
 */
export const closeResetCallback = createAuthMiddleware(async (context) => {
  if (context.path === '/reset-password/:token') {
    throw new APIError('NOT_FOUND');
  }
});

/**
 * A sign-in that checked the old password just before a reset can save its
 * session after the reset revoked them all. For a while after a password
 * changes, each new sign-in session is checked against the current password
 * and removed if the password it used no longer works. A sign-in that saves
 * its session before the password changes is ended by the reset's second
 * revocation instead.
 */
export function createResetSessionCheck(db: Database) {
  return {
    after: async (
      created: { id: string; userId: string },
      context: GenericEndpointContext | null,
    ) => {
      const password: unknown = context?.body?.password;

      if (context?.path !== '/sign-in/email' || typeof password !== 'string') {
        return;
      }

      const credential = await db
        .select({ hash: account.password, changedAt: account.updatedAt })
        .from(account)
        .where(
          and(
            eq(account.userId, created.userId),
            eq(account.providerId, 'credential'),
          ),
        )
        .get();

      if (
        !credential?.hash ||
        Date.now() - credential.changedAt.getTime() > recentChangeWindow
      ) {
        return;
      }

      if (
        await context.context.password.verify({
          hash: credential.hash,
          password,
        })
      ) {
        return;
      }

      await db.delete(session).where(eq(session.id, created.id));

      throw new APIError('UNAUTHORIZED', {
        message: 'Invalid email or password',
      });
    },
  };
}
