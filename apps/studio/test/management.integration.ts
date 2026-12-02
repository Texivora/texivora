import { readFile } from 'node:fs/promises';
import { createDatabase, withActorTransaction } from '@texivora/database';
import * as schema from '@texivora/database/schema';
import {
  applicationGrants,
  applications,
  auditEvents,
  authRateLimits,
  invitations,
  session as sessions,
  user,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { createAuthPolicy } from '../src/server/auth-policy';
import { createAuthRateLimitStorage } from '../src/server/auth-rate-limit';
import { createManagement } from '../src/server/management';
import { createSharing, hashInvitationToken } from '../src/server/sharing';

const connectionString = process.env.TEST_DATABASE_URL;
const migrationConnectionString = process.env.TEST_MIGRATION_DATABASE_URL;

if (
  !connectionString ||
  !migrationConnectionString ||
  !new URL(connectionString).pathname.endsWith('_test') ||
  !new URL(migrationConnectionString).pathname.endsWith('_test')
) {
  throw new Error(
    'Set TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL to a dedicated database ending in _test.',
  );
}

const runtimeTarget = new URL(connectionString);
const migrationTarget = new URL(migrationConnectionString);

if (
  runtimeTarget.host !== migrationTarget.host ||
  runtimeTarget.pathname !== migrationTarget.pathname ||
  runtimeTarget.username !== 'platform_app'
) {
  throw new Error(
    'Integration credentials must target the same test database with platform_app as runtime.',
  );
}

const database = createDatabase(connectionString);
const migrationDatabase = createDatabase(migrationConnectionString);

beforeAll(async () => {
  await migrate(migrationDatabase.db, {
    migrationsFolder: '../../packages/database/migrations',
  });
  await applyRuntimePrivileges();
});

async function applyRuntimePrivileges() {
  await migrationDatabase.db.execute(
    sql.raw(
      await readFile(
        new URL(
          '../../../packages/database/permissions/runtime.sql',
          import.meta.url,
        ),
        'utf8',
      ),
    ),
  );
}

afterAll(async () => {
  await database.close();
  await migrationDatabase.close();
});

async function fixture() {
  const owner = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Owner',
    emailVerified: true,
  };
  const client = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Client',
    emailVerified: true,
  };
  const stranger = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Stranger',
    emailVerified: true,
  };
  await database.db.insert(user).values([owner, client, stranger]);
  const management = createManagement(database.db, owner.id);
  const workspace = await management.saveWorkspace({ name: 'Workspace' });

  if (!workspace) {
    throw new Error('Workspace creation returned no record.');
  }

  const first = await management.saveApplication(workspace.id, {
    name: 'First',
    description: '',
    externalUrl: 'https://example.com',
  });
  const sibling = await management.saveApplication(workspace.id, {
    name: 'Sibling',
    description: '',
    externalUrl: '',
  });

  if (!first || !sibling) {
    throw new Error('Application creation returned no record.');
  }

  return {
    owner,
    client,
    stranger,
    workspace,
    first,
    sibling,
    management,
    sharing: createSharing(database.db, owner),
  };
}

describe('PostgreSQL authorization and invitations', () => {
  it('filters settings in SQL by literal name and owned workspace, excluding clients and other tenants', async () => {
    const { management, workspace, first, client, stranger, sharing } =
      await fixture();
    const secondWorkspace = await management.saveWorkspace({
      name: 'Percent % workspace',
    });
    const foreign = createManagement(database.db, stranger.id);
    const foreignWorkspace = await foreign.saveWorkspace({
      name: 'Foreign workspace',
    });

    if (!secondWorkspace || !foreignWorkspace) {
      throw new Error('Expected workspaces.');
    }

    const second = await management.saveApplication(secondWorkspace.id, {
      name: 'First 100% literal',
      description: '',
      externalUrl: '',
    });
    await foreign.saveApplication(foreignWorkspace.id, {
      name: 'First private',
      description: '',
      externalUrl: '',
    });
    expect(
      (await management.searchManagedApplications('fIR')).map(
        (item) => item.id,
      ),
    ).toEqual(expect.arrayContaining([first.id, second?.id]));
    expect(
      (await management.searchManagedApplications('first', workspace.id)).map(
        (item) => item.id,
      ),
    ).toEqual([first.id]);
    expect(
      await management.searchManagedApplications('', foreignWorkspace.id),
    ).toEqual([]);
    expect(
      (await management.searchManagedApplications('%')).map((item) => item.id),
    ).toEqual([second?.id]);
    expect(await management.searchManagedApplications('_')).toEqual([]);
    expect(
      (await management.listWorkspaces('%')).map((item) => item.id),
    ).toEqual([secondWorkspace.id]);
    expect(await management.listWorkspaces('Foreign')).toEqual([]);
    const invitation = await sharing.invite(first.id, client.email);
    await createSharing(database.db, client).accept(invitation.token);
    const clientManagement = createManagement(database.db, client.id);
    expect(await clientManagement.listApplications()).toHaveLength(1);
    expect(
      await clientManagement.searchManagedApplications('First', workspace.id),
    ).toEqual([]);
  });

  it('deletes only owned workspaces, revokes grants and invitations, and preserves audit records', async () => {
    const { owner, client, stranger, workspace, first, management, sharing } =
      await fixture();
    const accepted = await sharing.invite(first.id, client.email);
    await createSharing(database.db, client).accept(accepted.token);
    const pending = await sharing.invite(first.id, stranger.email);
    await expect(
      createManagement(database.db, stranger.id).deleteWorkspace(workspace.id),
    ).rejects.toThrow(AccessDeniedError);
    expect(
      (await management.listWorkspaces()).some(
        (item) => item.id === workspace.id,
      ),
    ).toBe(true);
    await management.deleteWorkspace(workspace.id);
    expect(
      (await management.listWorkspaces()).some(
        (item) => item.id === workspace.id,
      ),
    ).toBe(false);
    expect(await management.listApplications()).toEqual([]);
    expect(
      await createManagement(database.db, client.id).listApplications(),
    ).toEqual([]);
    await expect(
      management.requireWorkspaceOwner(workspace.id),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      management.requireApplication(first.id, 'read'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      management.saveWorkspace({ name: 'Resurrected' }, workspace.id),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      management.saveApplication(workspace.id, {
        name: 'New',
        description: '',
        externalUrl: '',
      }),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      management.setWorkspaceImage(workspace.id, 'forbidden'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      createSharing(database.db, stranger).accept(pending.token),
    ).rejects.toThrow(AccessDeniedError);
    expect(
      await migrationDatabase.db
        .select()
        .from(applicationGrants)
        .where(eq(applicationGrants.applicationId, first.id)),
    ).toEqual([]);
    const events = await migrationDatabase.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, workspace.id));
    expect(events.map((event) => event.operation)).toEqual(
      expect.arrayContaining([
        'workspace.created',
        'workspace.deleted',
        'invitation.accepted',
      ]),
    );
    expect(
      events.find((event) => event.operation === 'workspace.deleted')?.actorId,
    ).toBe(owner.id);
    expect(
      (
        await migrationDatabase.db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace.id))
      )[0]?.deletedAt,
    ).toBeInstanceOf(Date);
  });

  it('rolls workspace deletion, grants and invitation revocation back when audit insertion fails', async () => {
    const { client, workspace, first, management, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    await createSharing(database.db, client).accept(invitation.token);
    await migrationDatabase.db.execute(
      sql`ALTER TABLE audit_events ADD CONSTRAINT test_reject_workspace_delete CHECK (operation <> 'workspace.deleted') NOT VALID`,
    );

    try {
      await expect(management.deleteWorkspace(workspace.id)).rejects.toThrow();
      expect(
        (await management.requireWorkspaceOwner(workspace.id)).deletedAt,
      ).toBeNull();
      expect(
        await createManagement(database.db, client.id).listApplications(),
      ).toHaveLength(1);
      expect(
        (
          await migrationDatabase.db
            .select()
            .from(invitations)
            .where(eq(invitations.id, invitation.invitationId))
        )[0]?.revokedAt,
      ).toBeNull();
    } finally {
      await migrationDatabase.db.execute(
        sql`ALTER TABLE audit_events DROP CONSTRAINT test_reject_workspace_delete`,
      );
    }
  });

  it('serializes workspace deletion with invitation acceptance so deleted scopes retain no grants', async () => {
    const { client, workspace, first, management, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    await Promise.allSettled([
      createSharing(database.db, client).accept(invitation.token),
      management.deleteWorkspace(workspace.id),
    ]);
    expect(
      (
        await migrationDatabase.db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace.id))
      )[0]?.deletedAt,
    ).toBeInstanceOf(Date);
    expect(
      await migrationDatabase.db
        .select()
        .from(applicationGrants)
        .where(eq(applicationGrants.applicationId, first.id)),
    ).toEqual([]);
    expect(
      await createManagement(database.db, client.id).listApplications(),
    ).toEqual([]);
  });

  it('restricts workspace images to owners and audits replacement and removal without image payloads', async () => {
    const { owner, client, workspace, management } = await fixture();
    const firstKey = `workspaces/${workspace.id}/first-image`;
    const secondKey = `workspaces/${workspace.id}/second-image`;
    expect(
      await management.setWorkspaceImage(workspace.id, firstKey),
    ).toBeNull();
    expect(
      (await management.listWorkspaces()).find(
        (item) => item.id === workspace.id,
      )?.imageUrl,
    ).toContain(`/api/workspaces/${workspace.id}/image?v=first-image`);
    await expect(
      createManagement(database.db, client.id).setWorkspaceImage(
        workspace.id,
        'forbidden',
      ),
    ).rejects.toThrow(AccessDeniedError);
    expect(await management.setWorkspaceImage(workspace.id, secondKey)).toBe(
      firstKey,
    );
    expect(await management.setWorkspaceImage(workspace.id, null)).toBe(
      secondKey,
    );
    expect(
      (await management.listWorkspaces()).find(
        (item) => item.id === workspace.id,
      )?.imageUrl,
    ).toBeNull();
    const events = await migrationDatabase.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.actorId, owner.id));
    expect(events.map((event) => event.operation)).toEqual(
      expect.arrayContaining([
        'workspace.image_updated',
        'workspace.image_removed',
      ]),
    );
    expect(JSON.stringify(events)).not.toContain(firstKey);
    expect(JSON.stringify(events)).not.toContain(secondKey);
  });

  it('rolls image metadata back when its audit write fails', async () => {
    const { workspace, management } = await fixture();
    await management.setWorkspaceImage(workspace.id, 'existing-image');
    await migrationDatabase.db.execute(
      sql`ALTER TABLE audit_events ADD CONSTRAINT test_reject_image_update CHECK (operation <> 'workspace.image_updated') NOT VALID`,
    );

    try {
      await expect(
        management.setWorkspaceImage(workspace.id, 'must-not-persist'),
      ).rejects.toThrow();
      expect(
        (await management.requireWorkspaceOwner(workspace.id)).imageKey,
      ).toBe('existing-image');
    } finally {
      await migrationDatabase.db.execute(
        sql`ALTER TABLE audit_events DROP CONSTRAINT test_reject_image_update`,
      );
    }
  });

  it('removes previous column grants when reapplying the runtime permission baseline', async () => {
    await migrationDatabase.db.execute(
      sql`GRANT UPDATE (operation) ON audit_events TO platform_app`,
    );

    try {
      const before = await database.db.execute(
        sql`SELECT has_column_privilege(current_user, 'audit_events', 'operation', 'UPDATE') AS allowed`,
      );
      expect(before[0]?.allowed).toBe(true);
      await applyRuntimePrivileges();
      const after = await database.db.execute(
        sql`SELECT has_column_privilege(current_user, 'audit_events', 'operation', 'UPDATE') AS allowed`,
      );
      expect(after[0]?.allowed).toBe(false);
      await expect(
        database.db.execute(
          sql`UPDATE audit_events SET operation = 'tampered' WHERE false`,
        ),
      ).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    } finally {
      await applyRuntimePrivileges();
    }
  });

  it('uses a non-owner runtime login with no privileged role attributes or memberships', async () => {
    const roles = await database.db.execute(
      sql`SELECT current_user AS name, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    expect(roles[0]).toEqual({
      name: 'platform_app',
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      rolbypassrls: false,
    });
    const owned = await database.db.execute(
      sql`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname IN ('public', 'drizzle') AND c.relowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)`,
    );
    expect(owned).toHaveLength(0);
    const memberships = await database.db.execute(
      sql`SELECT roleid FROM pg_auth_members WHERE member = (SELECT oid FROM pg_roles WHERE rolname = current_user)`,
    );
    expect(memberships).toHaveLength(0);
  });

  it('denies runtime audit reads, modification, deletion, truncation and schema changes', async () => {
    const { owner } = await fixture();
    const before = await migrationDatabase.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.actorId, owner.id));
    const [migrationRole] = await migrationDatabase.db.execute(
      sql`SELECT current_user AS name`,
    );

    if (typeof migrationRole?.name !== 'string') {
      throw new Error('Could not identify the migration role.');
    }

    for (const statement of [
      sql`SELECT * FROM audit_events`,
      sql`UPDATE audit_events SET operation = 'tampered' WHERE actor_id = ${owner.id}`,
      sql`DELETE FROM audit_events WHERE actor_id = ${owner.id}`,
      sql`TRUNCATE audit_events`,
      sql`ALTER TABLE audit_events DISABLE TRIGGER ALL`,
      sql`CREATE TABLE public.runtime_privilege_probe (id text)`,
      sql`CREATE TEMP TABLE runtime_temp_probe (id text)`,
      sql`CREATE SCHEMA runtime_schema_probe`,
      sql`SELECT * FROM drizzle.__drizzle_migrations`,
      sql`SET ROLE ${sql.identifier(migrationRole.name)}`,
    ]) {
      await expect(database.db.execute(statement)).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }

    const after = await migrationDatabase.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.actorId, owner.id));
    expect(after).toEqual(before);
  });

  it('denies runtime ownership changes, application reassignment and invitation tampering', async () => {
    const { owner, client, first, workspace, sharing } = await fixture();
    const second = await fixture();
    const invitation = await sharing.invite(first.id, client.email);

    for (const statement of [
      sql`UPDATE workspaces SET owner_id = ${client.id} WHERE id = ${workspace.id}`,
      sql`UPDATE applications SET workspace_id = ${second.workspace.id} WHERE id = ${first.id}`,
      sql`UPDATE invitations SET email = ${owner.email} WHERE id = ${invitation.invitationId}`,
      sql`UPDATE invitations SET token_hash = 'tampered' WHERE id = ${invitation.invitationId}`,
      sql`UPDATE invitations SET expires_at = now() + interval '1 year' WHERE id = ${invitation.invitationId}`,
      sql`DELETE FROM applications WHERE id = ${first.id}`,
    ]) {
      await expect(database.db.execute(statement)).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }

    await createSharing(database.db, client).accept(invitation.token);
    expect(
      (
        await createManagement(database.db, owner.id).requireApplication(
          first.id,
          'read',
        )
      ).workspaceId,
    ).toBe(workspace.id);
  });

  it('limits a client to one application and denies direct sibling reads and writes', async () => {
    const { owner, client, stranger, workspace, first, sibling } =
      await fixture();
    await migrationDatabase.db
      .insert(applicationGrants)
      .values({ applicationId: first.id, userId: client.id, role: 'client' });
    const clientManagement = createManagement(database.db, client.id);
    expect(await clientManagement.listWorkspaces()).toEqual([]);
    expect(
      (await clientManagement.listApplications()).map((app) => app.id),
    ).toEqual([first.id]);
    await expect(
      clientManagement.requireApplication(sibling.id, 'read'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.saveApplication(
        workspace.id,
        { name: 'Attack', description: '', externalUrl: '' },
        sibling.id,
      ),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      createManagement(database.db, stranger.id).saveWorkspace(
        { name: 'Attack' },
        workspace.id,
      ),
    ).rejects.toThrow(AccessDeniedError);
    expect(
      (
        await createManagement(database.db, owner.id).requireApplication(
          sibling.id,
          'read',
        )
      ).name,
    ).toBe('Sibling');
  });

  it('audits mutations without storing user-supplied payloads', async () => {
    const { owner, workspace, first, management } = await fixture();
    await management.saveApplication(
      workspace.id,
      {
        name: 'Updated',
        description: 'sensitive-input-sentinel',
        externalUrl: '',
      },
      first.id,
    );
    const events = await migrationDatabase.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.actorId, owner.id));
    expect(events.map((event) => event.operation)).toEqual(
      expect.arrayContaining([
        'workspace.created',
        'application.created',
        'application.updated',
      ]),
    );
    expect(events.every((event) => event.executionId.length > 0)).toBe(true);
    expect(JSON.stringify(events)).not.toContain('sensitive-input-sentinel');
  });

  it('rolls a business mutation back when its audit write fails', async () => {
    const { first, workspace, management } = await fixture();
    await migrationDatabase.db.execute(
      sql`ALTER TABLE audit_events ADD CONSTRAINT test_reject_application_update CHECK (operation <> 'application.updated') NOT VALID`,
    );

    try {
      await expect(
        management.saveApplication(
          workspace.id,
          { name: 'Must roll back', description: '', externalUrl: '' },
          first.id,
        ),
      ).rejects.toThrow();
      expect((await management.requireApplication(first.id, 'read')).name).toBe(
        'First',
      );
    } finally {
      await migrationDatabase.db.execute(
        sql`ALTER TABLE audit_events DROP CONSTRAINT test_reject_application_update`,
      );
    }
  });

  it('rejects audit records whose application belongs to another workspace', async () => {
    const first = await fixture();
    const second = await fixture();
    await expect(
      database.db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: first.owner.id,
        workspaceId: first.workspace.id,
        applicationId: second.first.id,
        operation: 'test.invalid_scope',
        executionId: crypto.randomUUID(),
      }),
    ).rejects.toThrow();
  });

  it('binds invitations to recipients without requiring email verification, stores only hashes, and prevents replay', async () => {
    const { client, stranger, first, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    const [stored] = await migrationDatabase.db
      .select()
      .from(invitations)
      .where(eq(invitations.id, invitation.invitationId));
    expect(stored?.tokenHash).not.toBe(invitation.token);
    expect(stored?.tokenHash).toHaveLength(64);
    await expect(
      createSharing(database.db, stranger).accept(invitation.token),
    ).rejects.toThrow(AccessDeniedError);
    const unverifiedClient = { ...client, emailVerified: false };
    await createSharing(database.db, unverifiedClient).accept(invitation.token);
    await expect(
      createSharing(database.db, client).accept(invitation.token),
    ).rejects.toThrow(AccessDeniedError);
    const pendingCopy = await sharing.invite(first.id, client.email);
    await sharing.revoke(first.id, { userId: client.id });
    await expect(
      createManagement(database.db, client.id).requireApplication(
        first.id,
        'read',
      ),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      createSharing(database.db, client).accept(invitation.token),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      createSharing(database.db, client).accept(pendingCopy.token),
    ).rejects.toThrow(AccessDeniedError);
  });

  it('rejects expired and revoked invitations and permits one concurrent acceptance', async () => {
    const { client, first, sharing } = await fixture();
    const expired = await sharing.invite(first.id, client.email);
    await migrationDatabase.db
      .update(invitations)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitations.id, expired.invitationId));
    await expect(
      createSharing(database.db, client).accept(expired.token),
    ).rejects.toThrow(AccessDeniedError);
    const revoked = await sharing.invite(first.id, client.email);
    await sharing.revoke(first.id, { invitationId: revoked.invitationId });
    await expect(
      createSharing(database.db, client).accept(revoked.token),
    ).rejects.toThrow(AccessDeniedError);
    const current = await sharing.invite(first.id, client.email);
    const outcomes = await Promise.allSettled([
      createSharing(database.db, client).accept(current.token),
      createSharing(database.db, client).accept(current.token),
    ]);
    expect(
      outcomes.filter((outcome) => outcome.status === 'fulfilled'),
    ).toHaveLength(1);
  });
});

describe('durable auth rate limiting', () => {
  it('allows exactly the configured count across concurrent independent database clients', async () => {
    const secondDatabase = createDatabase(connectionString ?? '');
    const secret = 'test-secret-that-never-leaves-the-server';
    const key = `${crypto.randomUUID()}:198.51.100.42:/sign-in/email`;
    const first = createAuthRateLimitStorage(database.db, secret);
    const second = createAuthRateLimitStorage(secondDatabase.db, secret);

    try {
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, index) =>
          (index % 2 ? first : second).consume(key, { max: 5, window: 60 }),
        ),
      );
      expect(results.filter((result) => result.allowed)).toHaveLength(5);
      expect(
        results
          .filter((result) => !result.allowed)
          .every(
            (result) =>
              result.retryAfter !== null &&
              result.retryAfter > 0 &&
              result.retryAfter <= 60,
          ),
      ).toBe(true);
      const [stored] = await migrationDatabase.db
        .select()
        .from(authRateLimits)
        .where(
          eq(
            authRateLimits.keyHash,
            (await database.db.select().from(authRateLimits)).find(
              (row) => row.count === 6,
            )?.keyHash ?? '',
          ),
        );
      expect(stored?.keyHash).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(stored)).not.toContain('198.51.100.42');
      expect(JSON.stringify(stored)).not.toContain(secret);
      expect(
        await createAuthRateLimitStorage(secondDatabase.db, secret).consume(
          key,
          { max: 5, window: 60 },
        ),
      ).toMatchObject({ allowed: false });
    } finally {
      await secondDatabase.close();
    }
  });

  it('resets expired windows and keeps endpoint and secret scopes independent', async () => {
    const store = createAuthRateLimitStorage(database.db, 'expiry-secret');
    const key = `${crypto.randomUUID()}:client:/sign-in/email`;
    expect(await store.consume(key, { max: 1, window: 60 })).toEqual({
      allowed: true,
      retryAfter: null,
    });
    expect(await store.consume(key, { max: 1, window: 60 })).toMatchObject({
      allowed: false,
    });
    expect(
      await store.consume(`${key}/another-path`, { max: 1, window: 60 }),
    ).toMatchObject({ allowed: true });
    expect(
      await createAuthRateLimitStorage(database.db, 'another-secret').consume(
        key,
        { max: 1, window: 60 },
      ),
    ).toMatchObject({ allowed: true });
    await database.db.update(authRateLimits).set({ expiresAt: new Date(0) });
    expect(
      await createAuthRateLimitStorage(database.db, 'expiry-secret').consume(
        key,
        { max: 1, window: 60 },
      ),
    ).toEqual({ allowed: true, retryAfter: null });
    expect(await database.db.select().from(authRateLimits)).toHaveLength(1);
  });

  it('rejects invalid rules and propagates storage failure rather than allowing requests', async () => {
    const disconnected = createDatabase(connectionString ?? '');
    const store = createAuthRateLimitStorage(disconnected.db, 'failure-secret');
    await disconnected.close();
    await expect(
      store.consume('unavailable', { max: 1, window: 60 }),
    ).rejects.toThrow();
    await expect(
      store.consume('invalid', { max: 0, window: 60 }),
    ).rejects.toThrow();
  });
});

describe('database session lifecycle', () => {
  it('uses secure host-only cookies and rejects revoked and expired sessions immediately', async () => {
    const auth = betterAuth({
      ...createAuthPolicy('https://studio.example.test'),
      secret: 'integration-test-secret-at-least-thirty-two-characters',
      database: drizzleAdapter(database.db, { provider: 'pg', schema }),
      emailAndPassword: { enabled: true, requireEmailVerification: false },
      logger: { disabled: true },
    });

    async function register() {
      const response = await auth.handler(
        new Request('https://studio.example.test/api/auth/sign-up/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://studio.example.test',
          },
          body: JSON.stringify({
            name: 'Session test',
            email: `${crypto.randomUUID()}@example.test`,
            password: 'Local-test-password-123!',
          }),
        }),
      );
      expect(response.status).toBe(200);
      const cookies = response.headers.getSetCookie();
      const tokenCookie = cookies.find((cookie) =>
        cookie.startsWith('__Secure-better-auth.session_token='),
      );
      expect(tokenCookie).toBeDefined();
      expect(tokenCookie).toMatch(/; HttpOnly/i);
      expect(tokenCookie).toMatch(/; Secure/i);
      expect(tokenCookie).toMatch(/; SameSite=Lax/i);
      expect(tokenCookie).toMatch(/; Path=\//i);
      expect(tokenCookie).not.toMatch(/; Domain=/i);
      expect(cookies.some((cookie) => cookie.includes('session_data='))).toBe(
        false,
      );
      const headers = new Headers({
        cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
      });
      const current = await auth.api.getSession({ headers });
      expect(current).not.toBeNull();

      return { headers, current };
    }

    const revoked = await register();
    await auth.api.signOut({ headers: revoked.headers });
    expect(await auth.api.getSession({ headers: revoked.headers })).toBeNull();
    const expired = await register();
    await database.db
      .update(sessions)
      .set({ expiresAt: new Date(0) })
      .where(eq(sessions.id, expired.current?.session.id ?? ''));
    expect(await auth.api.getSession({ headers: expired.headers })).toBeNull();
    const denied = await auth.handler(
      new Request('https://studio.example.test/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://attacker.example.test',
        },
        body: JSON.stringify({
          email: 'nobody@example.test',
          password: 'Local-test-password-123!',
        }),
      }),
    );
    expect(denied.status).toBe(403);
  });
});

describe('row-level tenant isolation', () => {
  it('denies unscoped SQL and enforces owner/client policies without service filters', async () => {
    const { owner, client, stranger, workspace, first, sibling, sharing } =
      await fixture();
    const foreign = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    await createSharing(database.db, client).accept(invitation.token);
    expect(await database.db.select().from(workspaces)).toEqual([]);
    expect(await database.db.select().from(applications)).toEqual([]);
    expect(await database.db.select().from(invitations)).toEqual([]);
    expect(await database.db.select().from(applicationGrants)).toEqual([]);
    await expect(
      database.db.insert(workspaces).values({
        id: crypto.randomUUID(),
        name: 'unscoped',
        ownerId: owner.id,
      }),
    ).rejects.toMatchObject({ cause: { code: '42501' } });

    await withActorTransaction(database.db, owner.id, async (tx) => {
      expect((await tx.select().from(workspaces)).map((row) => row.id)).toEqual(
        [workspace.id],
      );
      expect(
        await tx
          .update(applications)
          .set({ name: 'forbidden' })
          .where(eq(applications.id, foreign.first.id))
          .returning(),
      ).toEqual([]);
    });
    await withActorTransaction(database.db, client.id, async (tx) => {
      expect(
        (await tx.select().from(applications)).map((row) => row.id),
      ).toEqual([first.id]);
      expect(await tx.select().from(workspaces)).toEqual([]);
      expect(await tx.select().from(invitations)).toEqual([]);
      expect(
        await tx
          .update(applications)
          .set({ name: 'forbidden' })
          .where(eq(applications.id, first.id))
          .returning(),
      ).toEqual([]);
      expect(
        await tx
          .delete(applicationGrants)
          .where(eq(applicationGrants.applicationId, first.id))
          .returning(),
      ).toEqual([]);
    });
    await expect(
      withActorTransaction(database.db, client.id, (tx) =>
        tx
          .insert(applicationGrants)
          .values({
            applicationId: sibling.id,
            userId: client.id,
            role: 'client',
          })
          .then(() => undefined),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(
      withActorTransaction(database.db, owner.id, (tx) =>
        tx
          .insert(auditEvents)
          .values({
            id: crypto.randomUUID(),
            actorId: stranger.id,
            workspaceId: workspace.id,
            operation: 'forged',
            executionId: crypto.randomUUID(),
          })
          .then(() => undefined),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    await sharing.revoke(first.id, { userId: client.id });
    expect(
      await withActorTransaction(database.db, client.id, (tx) =>
        tx.select().from(applications),
      ),
    ).toEqual([]);
  });

  it('clears identity on the same connection after success, rollback and alternating actors', async () => {
    const first = await fixture();
    const second = await fixture();
    await database.db.transaction(async (connection) => {
      const [initial] = await connection.execute<{ pid: number }>(
        sql`SELECT pg_backend_pid() AS pid`,
      );

      for (const scope of [first, second, first, second]) {
        const rows = await withActorTransaction(
          connection,
          scope.owner.id,
          async (tx) => {
            const [current] = await tx.execute<{ pid: number }>(
              sql`SELECT pg_backend_pid() AS pid`,
            );
            expect(current?.pid).toBe(initial?.pid);

            return tx.select().from(workspaces);
          },
        );
        expect(rows.map((row) => row.id)).toEqual([scope.workspace.id]);
        expect(await connection.select().from(workspaces)).toEqual([]);
      }

      await expect(
        withActorTransaction(connection, first.owner.id, async () => {
          throw new Error('rollback');
        }),
      ).rejects.toThrow('rollback');
      expect(await connection.select().from(workspaces)).toEqual([]);
    });
    expect(await database.db.select().from(workspaces)).toEqual([]);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) => {
        const scope = index % 2 ? first : second;

        return withActorTransaction(database.db, scope.owner.id, async (tx) => {
          const rows = await tx.select().from(workspaces);
          expect(rows.map((row) => row.id)).toEqual([scope.workspace.id]);
        });
      }),
    );
    expect(results).toHaveLength(20);
  });

  it('binds redemption to persisted identity and hides invitation data from recipients', async () => {
    const { client, stranger, first, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    await expect(
      createSharing(database.db, {
        id: stranger.id,
        email: client.email,
      }).accept(invitation.token),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      database.db.execute(
        sql`SELECT public.platform_accept_invitation(${await hashInvitationToken(invitation.token)}, 'unscoped', ${crypto.randomUUID()}) AS result`,
      ),
    ).resolves.toMatchObject([{ result: null }]);
    await createSharing(database.db, client).accept(invitation.token);
    expect(
      await withActorTransaction(database.db, client.id, (tx) =>
        tx.select().from(invitations),
      ),
    ).toEqual([]);
    await expect(
      withActorTransaction(database.db, client.id, (tx) =>
        tx
          .execute(
            sql`UPDATE invitations SET accepted_at = NULL WHERE id = ${invitation.invitationId}`,
          )
          .then(() => undefined),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

describe('RLS redemption transaction', () => {
  it('rolls grant and invitation acceptance back if the audit insert fails', async () => {
    const { client, first, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email);
    await migrationDatabase.db.execute(
      sql`ALTER TABLE audit_events ADD CONSTRAINT test_reject_redemption_audit CHECK (operation <> 'invitation.accepted') NOT VALID`,
    );

    try {
      await expect(
        createSharing(database.db, client).accept(invitation.token),
      ).rejects.toThrow();
      expect(
        await withActorTransaction(database.db, client.id, (tx) =>
          tx.select().from(applicationGrants),
        ),
      ).toEqual([]);
      const [stored] = await migrationDatabase.db
        .select()
        .from(invitations)
        .where(eq(invitations.id, invitation.invitationId));
      expect(stored?.acceptedAt).toBeNull();
    } finally {
      await migrationDatabase.db.execute(
        sql`ALTER TABLE audit_events DROP CONSTRAINT test_reject_redemption_audit`,
      );
    }

    await expect(
      createSharing(database.db, client).accept(invitation.token),
    ).resolves.toEqual({ applicationId: first.id });
  });

  it('enables tenant policies and restricts security-definer ownership and public execution', async () => {
    const tables = await database.db.execute<{
      relname: string;
      relrowsecurity: boolean;
    }>(
      sql`SELECT relname, relrowsecurity FROM pg_class WHERE oid IN ('public.workspaces'::regclass, 'public.applications'::regclass, 'public.application_grants'::regclass, 'public.invitations'::regclass, 'public.audit_events'::regclass)`,
    );
    expect(tables).toHaveLength(5);
    expect(tables.every((table) => table.relrowsecurity)).toBe(true);
    const functions = await database.db.execute<{
      owner: string;
      public_execute: boolean;
      proconfig: string[];
    }>(
      sql`SELECT pg_get_userbyid(p.proowner) AS owner, EXISTS (SELECT FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE') AS public_execute, p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname IN ('platform_owns_workspace', 'platform_owns_application', 'platform_can_read_application', 'platform_accept_invitation') AND p.prosecdef`,
    );
    expect(functions).toHaveLength(4);
    expect(
      functions.every(
        (fn) =>
          fn.owner !== 'platform_app' &&
          !fn.public_execute &&
          fn.proconfig.includes('search_path=pg_catalog, pg_temp'),
      ),
    ).toBe(true);
  });
});
