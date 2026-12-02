import type { Database } from '@texivora/database';
import { APIError } from 'better-auth/api';
import { findOpenInvitation } from '../services/sharing';

export function createSignupPolicy(
  db: Database,
  config: {
    SIGNUP_MODE: 'open' | 'invited';
    SIGNUP_OWNER_EMAIL?: string | undefined;
  },
) {
  async function isAllowed(email: string, token: string | null | undefined) {
    const address = email.toLowerCase();

    if (
      config.SIGNUP_MODE === 'open' ||
      config.SIGNUP_OWNER_EMAIL?.toLowerCase() === address
    ) {
      return true;
    }

    if (!token) {
      return false;
    }

    const invitation = await findOpenInvitation(db, token);

    return invitation?.email === address;
  }

  return {
    user: {
      create: {
        before: async (
          user: { email: string },
          context: { headers?: Headers | undefined } | null,
        ) => {
          const token = context?.headers?.get('x-invitation-token');

          if (!(await isAllowed(user.email, token))) {
            throw new APIError('FORBIDDEN', {
              message: 'Sign-up needs a valid invitation for this email.',
            });
          }
        },
      },
    },
  };
}
