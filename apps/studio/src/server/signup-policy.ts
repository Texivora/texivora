import type { Database } from '@texivora/database';
import {
  applications,
  invitations,
  workspaces,
} from '@texivora/database/schema';
import { APIError } from 'better-auth/api';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashInvitationToken } from './sharing';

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

    const [invitation] = await db
      .select({ id: invitations.id })
      .from(invitations)
      .innerJoin(applications, eq(invitations.applicationId, applications.id))
      .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
      .where(
        and(
          eq(invitations.tokenHash, await hashInvitationToken(token)),
          eq(invitations.email, address),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, new Date()),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);

    return Boolean(invitation);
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
