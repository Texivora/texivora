import '@tanstack/react-start/server-only';
import type { Database } from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  user,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { and, eq, isNull } from 'drizzle-orm';
import { createManagement } from './management';

export async function hashInvitationToken(token: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function createSharing(
  db: Database,
  actor: { id: string; email: string },
  executionId = crypto.randomUUID(),
) {
  const management = createManagement(db, actor.id, executionId);

  async function invite(applicationId: string, email: string) {
    const application = await management.requireApplication(
      applicationId,
      'share',
    );
    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    const tokenHash = await hashInvitationToken(token);
    const invitationId = crypto.randomUUID();

    await db.transaction(async (tx) => {
      await management.requireWorkspaceOwner(application.workspaceId, tx);
      await tx.insert(invitations).values({
        id: invitationId,
        applicationId,
        email: email.toLowerCase(),
        tokenHash,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      });
      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'invitation.created',
        executionId,
      });
    });

    return { token, invitationId };
  }

  async function accept(token: string) {
    const tokenHash = await hashInvitationToken(token);

    return db.transaction(async (tx) => {
      const [scope] = await tx
        .select({ workspaceId: workspaces.id })
        .from(invitations)
        .innerJoin(applications, eq(invitations.applicationId, applications.id))
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .where(
          and(
            eq(invitations.tokenHash, tokenHash),
            eq(invitations.email, actor.email.toLowerCase()),
            isNull(workspaces.deletedAt),
          ),
        )
        .for('share', { of: workspaces });

      if (!scope) {
        throw new AccessDeniedError(undefined);
      }

      const [invitation] = await tx
        .select()
        .from(invitations)
        .where(eq(invitations.tokenHash, tokenHash))
        .for('update');

      if (
        !invitation ||
        invitation.acceptedAt ||
        invitation.revokedAt ||
        invitation.expiresAt <= new Date() ||
        invitation.email !== actor.email.toLowerCase()
      ) {
        throw new AccessDeniedError(undefined);
      }

      const [application] = await tx
        .select()
        .from(applications)
        .where(eq(applications.id, invitation.applicationId));

      if (!application) {
        throw new AccessDeniedError(undefined);
      }

      await tx
        .insert(applicationGrants)
        .values({
          applicationId: invitation.applicationId,
          userId: actor.id,
          role: 'client',
        })
        .onConflictDoNothing();
      await tx
        .update(invitations)
        .set({ acceptedAt: new Date() })
        .where(eq(invitations.id, invitation.id));
      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: application.workspaceId,
        applicationId: application.id,
        operation: 'invitation.accepted',
        executionId,
      });

      return { applicationId: invitation.applicationId };
    });
  }

  async function listAccess(applicationId: string) {
    await management.requireApplication(applicationId, 'share');
    const grants = await db
      .select({ userId: user.id, name: user.name, email: user.email })
      .from(applicationGrants)
      .innerJoin(user, eq(applicationGrants.userId, user.id))
      .where(eq(applicationGrants.applicationId, applicationId));
    const pending = await db
      .select({
        id: invitations.id,
        email: invitations.email,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.applicationId, applicationId),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      );

    return { grants, pending };
  }

  async function revoke(
    applicationId: string,
    target: { userId?: string | undefined; invitationId?: string | undefined },
  ) {
    const application = await management.requireApplication(
      applicationId,
      'share',
    );

    await db.transaction(async (tx) => {
      await management.requireWorkspaceOwner(application.workspaceId, tx);

      if (target.userId) {
        const [recipient] = await tx
          .select({ email: user.email })
          .from(user)
          .where(eq(user.id, target.userId));

        if (recipient) {
          await tx
            .update(invitations)
            .set({ revokedAt: new Date() })
            .where(
              and(
                eq(invitations.applicationId, applicationId),
                eq(invitations.email, recipient.email.toLowerCase()),
              ),
            );
        }

        await tx
          .delete(applicationGrants)
          .where(
            and(
              eq(applicationGrants.applicationId, applicationId),
              eq(applicationGrants.userId, target.userId),
            ),
          );
      }

      if (target.invitationId) {
        await tx
          .update(invitations)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(invitations.applicationId, applicationId),
              eq(invitations.id, target.invitationId),
            ),
          );
      }

      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'access.revoked',
        executionId,
      });
    });
  }

  return { invite, accept, listAccess, revoke };
}
