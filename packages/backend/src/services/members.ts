import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  user,
  workspaceMembers,
  workspaces,
} from '@texivora/database/schema';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { advanceRules } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import { ownsWorkspace, storedRole } from './ownership';
import { Workspaces } from './workspaces';

const makeMembers = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const workspacesService = yield* Workspaces;
  const { db } = database;

  /** Who belongs to a workspace, and what each can open. Only for its owner. */
  const listMembers = Effect.fnUntraced(function* (workspaceId: string) {
    const { ownerId } =
      yield* workspacesService.requireWorkspaceOwner(workspaceId);
    const [members, grants] = yield* database.query(() =>
      db.batch([
        db
          .select({ id: user.id, name: user.name, email: user.email })
          .from(workspaceMembers)
          .innerJoin(user, eq(user.id, workspaceMembers.userId))
          .where(eq(workspaceMembers.workspaceId, workspaceId))
          .orderBy(asc(workspaceMembers.joinedAt), asc(user.id)),
        db
          .select({
            userId: applicationGrants.userId,
            id: applications.id,
            name: applications.name,
            role: storedRole(
              sql`${applicationGrants.role}`,
              sql`${applicationGrants.roleId}`,
            ),
          })
          .from(applicationGrants)
          .innerJoin(
            applications,
            eq(applications.id, applicationGrants.applicationId),
          )
          .where(eq(applications.workspaceId, workspaceId))
          .orderBy(asc(applications.name), asc(applications.id)),
      ]),
    );

    return members.map((member) => ({
      ...member,
      isOwner: member.id === ownerId,
      projects: grants
        .filter(({ userId }) => userId === member.id)
        .map(({ userId: _, ...project }) => project),
    }));
  });

  /** Takes someone out of a workspace, with all they could open in it. */
  const removeMember = Effect.fnUntraced(function* (
    workspaceId: string,
    userId: string,
  ) {
    const { id: actorId } = yield* Actor;
    const projects = db
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId));

    yield* database.commit(
      sql`${ownsWorkspace(actorId, workspaceId)} AND EXISTS (SELECT 1 FROM ${workspaceMembers} m JOIN ${workspaces} w ON w.id = m.workspace_id WHERE m.workspace_id = ${workspaceId} AND m.user_id = ${userId} AND w.owner_id <> m.user_id)`,
      [
        // An invitation that is still open would let them back in.
        db
          .update(invitations)
          .set({ revokedAt: new Date() })
          .where(
            and(
              inArray(invitations.applicationId, projects),
              isNull(invitations.acceptedAt),
              isNull(invitations.revokedAt),
              sql`${invitations.email} = (SELECT lower(email) FROM users WHERE id = ${userId})`,
            ),
          ),
        db
          .delete(applicationGrants)
          .where(
            and(
              inArray(applicationGrants.applicationId, projects),
              eq(applicationGrants.userId, userId),
            ),
          ),
        db
          .delete(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, userId),
            ),
          ),
        advanceRules(database, workspaceId),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          memberId: userId,
          operation: 'workspace.member_removed',
          executionId: execution.id,
        }),
      ],
    );
  });

  return { listMembers, removeMember };
});

export class Members extends Context.Service<Members>()(
  '@texivora/backend/Members',
  { make: makeMembers },
) {
  static layer = Layer.effect(Members, Members.make).pipe(
    Layer.provide(Workspaces.layer),
  );
}
