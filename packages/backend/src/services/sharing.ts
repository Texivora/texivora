import type { Database as DatabaseClient } from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  user,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AlreadySharedError,
  projectRole,
} from '@texivora/kernel';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { grantRoleSql, ownRoleOf } from './ownership';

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

/**
 * The columns for a role that every workspace has, or for the ID of one that
 * the workspace made. A Studio from before those reads such a person as a
 * viewer, so they never get more than their role gives.
 */
function assignedRole(role: string) {
  const known = projectRole.safeParse(role);

  return known.success
    ? { role: known.data, roleId: null }
    : { role: 'viewer' as const, roleId: role };
}

/** Whether the role is one of the project's own workspace. */
function canAssign(
  { roleId }: ReturnType<typeof assignedRole>,
  applicationId: string,
) {
  return roleId
    ? sql`EXISTS (SELECT 1 FROM roles r JOIN applications a ON a.workspace_id = r.workspace_id WHERE r.id = ${roleId} AND a.id = ${applicationId})`
    : sql`1`;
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
    role: string,
  ) {
    const { id: actorId } = yield* Actor;
    const application = yield* applicationsService.requireApplication(
      applicationId,
      'project.share',
    );
    const assigned = assignedRole(role);
    const recipient = email.toLowerCase();
    // Someone with access changes role from the access list; a second
    // invitation would be accepted without changing anything.
    const shared = sql`EXISTS (SELECT 1 FROM application_grants g JOIN users u ON u.id = g.user_id WHERE g.application_id = ${applicationId} AND lower(u.email) = ${recipient})`;
    const [existing] = yield* database.query(() =>
      db
        .select({ userId: applicationGrants.userId })
        .from(applicationGrants)
        .innerJoin(user, eq(applicationGrants.userId, user.id))
        .where(
          and(
            eq(applicationGrants.applicationId, applicationId),
            sql`lower(${user.email}) = ${recipient}`,
          ),
        )
        .limit(1),
    );

    if (existing) {
      return yield* Effect.fail(new AlreadySharedError(undefined));
    }

    const token = crypto.randomUUID();
    const tokenHash = yield* Effect.promise(() => hashInvitationToken(token));
    const invitationId = crypto.randomUUID();
    yield* database.commit(
      sql`${ownsApplication(actorId, applicationId)} AND NOT ${shared} AND ${canAssign(assigned, applicationId)}`,
      [
        // The newest invitation decides the role, so older ones stop working.
        db
          .update(invitations)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(invitations.applicationId, applicationId),
              eq(invitations.email, recipient),
              isNull(invitations.acceptedAt),
              isNull(invitations.revokedAt),
            ),
          ),
        db.insert(invitations).values({
          id: invitationId,
          applicationId,
          email: recipient,
          ...assigned,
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
      ],
    );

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
          roleId: invitation.roleId,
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
    yield* applicationsService.requireApplication(
      applicationId,
      'project.share',
    );
    const grants = yield* database.query(() =>
      db
        .select({
          userId: user.id,
          name: user.name,
          email: user.email,
          role: grantRoleSql(sql`${applicationGrants.role}`),
          ownRole: ownRoleOf('application_grants'),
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
          ownRole: ownRoleOf('invitations'),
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
      'project.share',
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
    role: string,
  ) {
    const { id: actorId } = yield* Actor;
    const application = yield* applicationsService.requireApplication(
      applicationId,
      'project.share',
    );
    const assigned = assignedRole(role);
    yield* database.commit(
      sql`${ownsApplication(actorId, applicationId)} AND ${canAssign(assigned, applicationId)} AND EXISTS (SELECT 1 FROM application_grants WHERE application_id = ${applicationId} AND user_id = ${userId})`,
      [
        db
          .update(applicationGrants)
          .set(assigned)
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
