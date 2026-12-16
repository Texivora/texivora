import type { Database as DatabaseClient } from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  user,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError, type ProjectRole } from '@texivora/kernel';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';

export async function hashInvitationToken(token: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function findOpenInvitation(db: DatabaseClient, token: string) {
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

function ownsApplication(actorId: string, applicationId: string) {
  return sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${applicationId} AND w.owner_id = ${actorId} AND w.deleted_at IS NULL)`;
}

const makeSharing = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const applicationsService = yield* Applications;
  const { db } = database;

  function findOpen(token: string) {
    return database.query(() => findOpenInvitation(db, token));
  }

  const invite = Effect.fnUntraced(function* (
    applicationId: string,
    email: string,
    role: ProjectRole,
  ) {
    const { id: actorId } = yield* Actor;
    const application = yield* applicationsService.requireApplication(
      applicationId,
      'share',
    );
    const token = crypto.randomUUID();
    const tokenHash = yield* Effect.promise(() => hashInvitationToken(token));
    const invitationId = crypto.randomUUID();
    yield* database.commit(ownsApplication(actorId, applicationId), [
      db.insert(invitations).values({
        id: invitationId,
        applicationId,
        email: email.toLowerCase(),
        role,
        tokenHash,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'invitation.created',
        executionId: execution.id,
      }),
    ]);

    return { token, invitationId };
  });

  const accept = Effect.fnUntraced(function* (token: string) {
    const { id: actorId } = yield* Actor;
    const tokenHash = yield* Effect.promise(() => hashInvitationToken(token));
    const [record] = yield* database.query(() =>
      db
        .select({ invitation: invitations, workspaceId: workspaces.id })
        .from(invitations)
        .innerJoin(applications, eq(invitations.applicationId, applications.id))
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .innerJoin(user, eq(user.id, actorId))
        .where(
          and(
            eq(invitations.tokenHash, tokenHash),
            sql`${invitations.email} = lower(${user.email})`,
            isNull(workspaces.deletedAt),
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const invitation = record.invitation;
    const authorized = sql`EXISTS (SELECT 1 FROM invitations i JOIN applications a ON a.id = i.application_id JOIN workspaces w ON w.id = a.workspace_id JOIN users u ON u.id = ${actorId} WHERE i.id = ${invitation.id} AND i.token_hash = ${tokenHash} AND i.email = lower(u.email) AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > CAST(unixepoch('subsec') * 1000 AS INTEGER) AND w.deleted_at IS NULL)`;
    yield* database.commit(authorized, [
      db
        .insert(applicationGrants)
        .values({
          applicationId: invitation.applicationId,
          userId: actorId,
          role: invitation.role,
        })
        .onConflictDoNothing(),
      db
        .update(invitations)
        .set({ acceptedAt: new Date() })
        .where(eq(invitations.id, invitation.id)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId: record.workspaceId,
        applicationId: invitation.applicationId,
        operation: 'invitation.accepted',
        executionId: execution.id,
      }),
    ]);

    return { applicationId: invitation.applicationId };
  });

  const listAccess = Effect.fnUntraced(function* (applicationId: string) {
    const { id: actorId } = yield* Actor;
    yield* applicationsService.requireApplication(applicationId, 'share');
    const grants = yield* database.query(() =>
      db
        .select({
          userId: user.id,
          name: user.name,
          email: user.email,
          role: applicationGrants.role,
        })
        .from(applicationGrants)
        .innerJoin(user, eq(applicationGrants.userId, user.id))
        .where(
          and(
            eq(applicationGrants.applicationId, applicationId),
            ownsApplication(actorId, applicationId),
          ),
        ),
    );
    const pending = yield* database.query(() =>
      db
        .select({
          id: invitations.id,
          email: invitations.email,
          role: invitations.role,
          expiresAt: invitations.expiresAt,
        })
        .from(invitations)
        .where(
          and(
            eq(invitations.applicationId, applicationId),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
            ownsApplication(actorId, applicationId),
          ),
        ),
    );

    return { grants, pending };
  });

  const revoke = Effect.fnUntraced(function* (
    applicationId: string,
    target: { userId?: string | undefined; invitationId?: string | undefined },
  ) {
    const { id: actorId } = yield* Actor;
    const application = yield* applicationsService.requireApplication(
      applicationId,
      'share',
    );
    const recipient = sql`SELECT lower(email) FROM users WHERE id = ${target.userId ?? ''}`;
    yield* database.commit(ownsApplication(actorId, applicationId), [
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
        actorId,
        workspaceId: application.workspaceId,
        applicationId,
        operation: 'access.revoked',
        executionId: execution.id,
      }),
    ]);
  });

  // Changes what someone the project is shared with may do. Their open
  // invitations keep the role they were sent with.
  const changeRole = Effect.fnUntraced(function* (
    applicationId: string,
    userId: string,
    role: ProjectRole,
  ) {
    const { id: actorId } = yield* Actor;
    const application = yield* applicationsService.requireApplication(
      applicationId,
      'share',
    );
    yield* database.commit(
      sql`${ownsApplication(actorId, applicationId)} AND EXISTS (SELECT 1 FROM application_grants WHERE application_id = ${applicationId} AND user_id = ${userId})`,
      [
        db
          .update(applicationGrants)
          .set({ role })
          .where(
            and(
              eq(applicationGrants.applicationId, applicationId),
              eq(applicationGrants.userId, userId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId: application.workspaceId,
          applicationId,
          operation: 'access.role_changed',
          executionId: execution.id,
        }),
      ],
    );
  });

  return { findOpen, invite, accept, listAccess, revoke, changeRole };
});

export class Sharing extends Context.Service<Sharing>()(
  '@texivora/backend/Sharing',
  { make: makeSharing },
) {
  static layer = Layer.effect(Sharing, Sharing.make);
}
