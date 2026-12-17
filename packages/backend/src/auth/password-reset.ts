import type { BetterAuthOptions } from 'better-auth';

/** How long a password reset link works, in seconds. */
export const passwordResetLifetime = 60 * 60;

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

/**
 * Password reset for email accounts. The link is emailed to the account's
 * address, works once within its lifetime, and signs the account out
 * everywhere when it is used.
 */
export function createPasswordReset({
  send,
  onSent,
  onReset,
}: {
  send: (to: string, subject: string, text: string) => Promise<void>;
  /** Told whether an email left; failures are not shown to the requester. */
  onSent: (sent: boolean) => void;
  onReset: () => void;
}) {
  return {
    resetPasswordTokenExpiresIn: passwordResetLifetime,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const email = passwordResetEmail(url);

      try {
        await send(user.email, email.subject, email.text);
        onSent(true);
      } catch {
        onSent(false);
      }
    },
    onPasswordReset: async () => onReset(),
  } satisfies Partial<NonNullable<BetterAuthOptions['emailAndPassword']>>;
}
