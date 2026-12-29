import { auditEvents } from '@texivora/database/schema';
import {
  AccessDeniedError,
  grantableAction,
  projectRole,
  RoleError,
} from '@texivora/kernel';
import { allowedActions, type RoleStart } from '@texivora/permissions-plugin';
import {
  hiddenPages,
  roleRules,
  roles,
} from '@texivora/permissions-plugin/tables';
import { asc, eq, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { ownsWorkspace } from './ownership';
import { tenantTable } from './tenant-table';
import { Workspaces } from './workspaces';

type RoleValues = {
  name: string;
  startsWith: RoleStart;
  rules: { action: string; allows: boolean }[];
};

/** Whether someone has the role, or an invitation that is still open gives it. */
function isUsed(roleId: string | SQL) {
  return sql<boolean>`(EXISTS (SELECT 1 FROM application_grants g WHERE g.role_id = ${roleId}) OR EXISTS (SELECT 1 FROM invitations i WHERE i.role_id = ${roleId} AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > CAST(unixepoch('subsec') * 1000 AS INTEGER)))`;
}

const makeRoles = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const workspacesService = yield* Workspaces;
  const { db } = database;

  function tables(workspaceId: string) {
    return {
      roles: tenantTable(db, roles, { workspaceId }),
      rules: tenantTable(db, roleRules, { workspaceId }),
    };
  }

  const record = Effect.fnUntraced(function* (
    workspaceId: string,
    operation: string,
  ) {
    const { id: actorId } = yield* Actor;

    return db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId,
      workspaceId,
      operation,
      executionId: execution.id,
    });
  });

  /** The roles that a workspace made itself. Only for its owner. */
  const listRoles = Effect.fnUntraced(function* (workspaceId: string) {
    yield* workspacesService.requireWorkspaceOwner(workspaceId);
    const stored = tables(workspaceId);
    const [found, rules] = yield* database.query(() =>
      db.batch([
        stored.roles.select().orderBy(asc(sql`lower(${roles.name})`)),
        stored.rules.select().orderBy(asc(roleRules.action)),
      ]),
    );

    return found.map(({ id, name, startsWith }) => ({
      id,
      name,
      startsWith,
      actions: allowedActions(
        { startsWith, rules: rules.filter(({ roleId }) => roleId === id) },
        grantableAction.options,
      ),
    }));
  });

  const requireFreeName = Effect.fnUntraced(function* (
    workspaceId: string,
    name: string,
    roleId?: string,
  ) {
    const others = yield* listRoles(workspaceId);
    const taken = [
      ...projectRole.options,
      ...others.filter(({ id }) => id !== roleId).map((role) => role.name),
    ];

    if (taken.some((other) => other.toLowerCase() === name.toLowerCase())) {
      return yield* Effect.fail(new RoleError({ reason: 'name' }));
    }
  });

  const createRole = Effect.fnUntraced(function* (
    workspaceId: string,
    { rules, ...values }: RoleValues,
  ) {
    const { id: actorId } = yield* Actor;
    yield* requireFreeName(workspaceId, values.name);
    const id = crypto.randomUUID();
    const stored = tables(workspaceId);

    yield* database.commit(ownsWorkspace(actorId, workspaceId), [
      stored.roles.insert({ id, ...values }),
      ...rules.map((rule) => stored.rules.insert({ roleId: id, ...rule })),
      yield* record(workspaceId, 'role.created'),
    ]);

    return { id };
  });

  /** Changes a role, at once for everyone who has it. */
  const updateRole = Effect.fnUntraced(function* (
    workspaceId: string,
    roleId: string,
    { rules, ...values }: RoleValues,
  ) {
    const { id: actorId } = yield* Actor;
    yield* requireFreeName(workspaceId, values.name, roleId);
    const stored = tables(workspaceId);

    yield* database.commit(
      sql`${ownsWorkspace(actorId, workspaceId)} AND ${stored.roles.has(eq(roles.id, roleId))}`,
      [
        stored.roles.update(values, eq(roles.id, roleId)),
        stored.rules.delete(eq(roleRules.roleId, roleId)),
        ...rules.map((rule) => stored.rules.insert({ roleId, ...rule })),
        yield* record(workspaceId, 'role.updated'),
      ],
    );
  });

  /** Deletes a role that nobody has. */
  const deleteRole = Effect.fnUntraced(function* (
    workspaceId: string,
    roleId: string,
  ) {
    const { id: actorId } = yield* Actor;
    yield* workspacesService.requireWorkspaceOwner(workspaceId);
    const stored = tables(workspaceId);
    const [found] = yield* database.query(() =>
      db
        .select({ used: isUsed(roleId) })
        .from(roles)
        .where(
          sql`${roles.id} = ${roleId} AND ${roles.workspaceId} = ${workspaceId}`,
        ),
    );

    if (!found) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    if (found.used) {
      return yield* Effect.fail(new RoleError({ reason: 'used' }));
    }

    yield* database.commit(
      sql`${ownsWorkspace(actorId, workspaceId)} AND ${stored.roles.has(eq(roles.id, roleId))} AND NOT ${isUsed(roleId)}`,
      [
        stored.rules.delete(eq(roleRules.roleId, roleId)),
        db.delete(hiddenPages).where(eq(hiddenPages.role, roleId)),
        stored.roles.delete(eq(roles.id, roleId)),
        yield* record(workspaceId, 'role.deleted'),
      ],
    );
  });

  return { listRoles, createRole, updateRole, deleteRole };
});

export class Roles extends Context.Service<Roles>()('@texivora/backend/Roles', {
  make: makeRoles,
}) {
  static layer = Layer.effect(Roles, Roles.make).pipe(
    Layer.provide(Workspaces.layer),
  );
}
