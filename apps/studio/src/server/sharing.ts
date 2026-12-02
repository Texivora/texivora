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
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { createManagement } from './management';
import { commitMutation } from './mutation';

export async function hashInvitationToken(token: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function findOpenInvitation(db: Database, token: string) {
  const [invitation] = await db
    .select({ email: invitations.email })
    .from(invitations)
    .innerJoin(applications, eq(invitations.applicationId, applications.id))
    .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
    .where(
      and(
        eq(invitations.tokenHash, await hashInvitationToken(token)),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);

  return invitation ?? null;
}

export function createSharing(
  db: Database,
  actor: { id: string; email: string },
  executionId = crypto.randomUUID(),
) {
  const management = createManagement(db, actor.id, executionId);

  function ownsApplication(applicationId: string) {
    return sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${applicationId} AND w.owner_id = ${actor.id} AND w.deleted_at IS NULL)`;
  }

  async function invite(applicationId: string, email: string) {
    const application = await management.requireApplication(
      applicationId,
      'share',
    );
    const token = crypto.randomUUID();
    const tokenHash = await hashInvitationToken(token);
    const invitationId = crypto.randomUUID();
    await commitMutation(db, ownsApplication(applicationId), [
      db.insert(invitations).values({
        id: invitationId,
        applicationId,
        email: email.toLowerCase(),
        tokenHash,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'invitation.created',
        executionId,
      }),
    ]);

    return { token, invitationId };
  }

  async function accept(token: string) {
    const tokenHash = await hashInvitationToken(token);
    const [record] = await db
      .select({ invitation: invitations, workspaceId: workspaces.id })
      .from(invitations)
      .innerJoin(applications, eq(invitations.applicationId, applications.id))
      .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
      .innerJoin(user, eq(user.id, actor.id))
      .where(
        and(
          eq(invitations.tokenHash, tokenHash),
          sql`${invitations.email} = lower(${user.email})`,
          isNull(workspaces.deletedAt),
        ),
      );

    if (!record) {
      throw new AccessDeniedError(undefined);
    }

    const invitation = record.invitation;
    const authorized = sql`EXISTS (SELECT 1 FROM invitations i JOIN applications a ON a.id = i.application_id JOIN workspaces w ON w.id = a.workspace_id JOIN users u ON u.id = ${actor.id} WHERE i.id = ${invitation.id} AND i.token_hash = ${tokenHash} AND i.email = lower(u.email) AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > CAST(unixepoch('subsec') * 1000 AS INTEGER) AND w.deleted_at IS NULL)`;
    await commitMutation(db, authorized, [
      db
        .insert(applicationGrants)
        .values({
          applicationId: invitation.applicationId,
          userId: actor.id,
          role: 'client',
        })
        .onConflictDoNothing(),
      db
        .update(invitations)
        .set({ acceptedAt: new Date() })
        .where(eq(invitations.id, invitation.id)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: record.workspaceId,
        applicationId: invitation.applicationId,
        operation: 'invitation.accepted',
        executionId,
      }),
    ]);

    return { applicationId: invitation.applicationId };
  }

  async function listAccess(applicationId: string) {
    await management.requireApplication(applicationId, 'share');
    const grants = await db
      .select({ userId: user.id, name: user.name, email: user.email })
      .from(applicationGrants)
      .innerJoin(user, eq(applicationGrants.userId, user.id))
      .where(
        and(
          eq(applicationGrants.applicationId, applicationId),
          ownsApplication(applicationId),
        ),
      );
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
          ownsApplication(applicationId),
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
    const recipient = sql`SELECT lower(email) FROM users WHERE id = ${target.userId ?? ''}`;
    await commitMutation(db, ownsApplication(applicationId), [
      db
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(invitations.applicationId, applicationId),
            sql`(${invitations.id} = ${target.invitationId ?? ''} OR ${invitations.email} = (${recipient}))`,
          ),
        ),
      db
        .delete(applicationGrants)
        .where(
          and(
            eq(applicationGrants.applicationId, applicationId),
            eq(applicationGrants.userId, target.userId ?? ''),
          ),
        ),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'access.revoked',
        executionId,
      }),
    ]);
  }

  return { invite, accept, listAccess, revoke };
}
