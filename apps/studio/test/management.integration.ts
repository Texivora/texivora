import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';

import { createDatabase } from '@management-platform/database';

import { applicationGrants, auditEvents, invitations, user } from '@management-platform/database/schema';

import { AccessDeniedError } from '@management-platform/kernel';

import { eq, sql } from 'drizzle-orm';

import { migrate } from 'drizzle-orm/postgres-js/migrator';

import { createManagement } from '../src/server/management';

import { createSharing } from '../src/server/sharing';

const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString || !new URL(connectionString).pathname.endsWith('_test')) {
  throw new Error('Set TEST_DATABASE_URL to a dedicated database ending in _test.');
}

const database = createDatabase(connectionString);

beforeAll(async () => {
  await migrate(database.db, { migrationsFolder: '../../packages/database/migrations' });
});

afterAll(() => database.close());

async function fixture() {
  const owner = { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test`, name: 'Owner', emailVerified: true };
  const client = { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test`, name: 'Client', emailVerified: true };
  const stranger = { id: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test`, name: 'Stranger', emailVerified: true };
  await database.db.insert(user).values([owner, client, stranger]);
  const management = createManagement(database.db, owner.id);
  const workspace = await management.saveWorkspace({ name: 'Workspace' });

  if (!workspace) {
    throw new Error('Workspace creation returned no record.');
  }

  const first = await management.saveApplication(workspace.id, { name: 'First', description: '', externalUrl: 'https://example.com' });
  const sibling = await management.saveApplication(workspace.id, { name: 'Sibling', description: '', externalUrl: '' });

  if (!first || !sibling) {
    throw new Error('Application creation returned no record.');
  }

  return { owner, client, stranger, workspace, first, sibling, management, sharing: createSharing(database.db, owner) };
}

describe('PostgreSQL authorization and invitations', () => {
  it('limits a client to one application and denies direct sibling reads and writes', async () => {
    const { owner, client, stranger, workspace, first, sibling } = await fixture();
    await database.db.insert(applicationGrants).values({ applicationId: first.id, userId: client.id, role: 'client' });
    const clientManagement = createManagement(database.db, client.id);
    expect(await clientManagement.listWorkspaces()).toEqual([]);
    expect((await clientManagement.listApplications()).map((app) => app.id)).toEqual([first.id]);
    await expect(clientManagement.requireApplication(sibling.id, 'read')).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.saveApplication(workspace.id, { name: 'Attack', description: '', externalUrl: '' }, sibling.id),
    ).rejects.toThrow(AccessDeniedError);
    await expect(createManagement(database.db, stranger.id).saveWorkspace({ name: 'Attack' }, workspace.id)).rejects.toThrow(
      AccessDeniedError,
    );
    expect((await createManagement(database.db, owner.id).requireApplication(sibling.id, 'read')).name).toBe('Sibling');
  });

  it('audits mutations without storing user-supplied payloads', async () => {
    const { owner, workspace, first, management } = await fixture();
    await management.saveApplication(workspace.id, { name: 'Updated', description: 'sensitive-input-sentinel', externalUrl: '' }, first.id);
    const events = await database.db.select().from(auditEvents).where(eq(auditEvents.actorId, owner.id));
    expect(events.map((event) => event.operation)).toEqual(
      expect.arrayContaining(['workspace.created', 'application.created', 'application.updated']),
    );
    expect(events.every((event) => event.executionId.length > 0)).toBe(true);
    expect(JSON.stringify(events)).not.toContain('sensitive-input-sentinel');
  });

  it('rolls a business mutation back when its audit write fails', async () => {
    const { first, workspace, management } = await fixture();
    await database.db.execute(
      sql`ALTER TABLE audit_events ADD CONSTRAINT test_reject_application_update CHECK (operation <> 'application.updated') NOT VALID`,
    );

    try {
      await expect(
        management.saveApplication(workspace.id, { name: 'Must roll back', description: '', externalUrl: '' }, first.id),
      ).rejects.toThrow();
      expect((await management.requireApplication(first.id, 'read')).name).toBe('First');
    } finally {
      await database.db.execute(sql`ALTER TABLE audit_events DROP CONSTRAINT test_reject_application_update`);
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
    const [stored] = await database.db.select().from(invitations).where(eq(invitations.id, invitation.invitationId));
    expect(stored?.tokenHash).not.toBe(invitation.token);
    expect(stored?.tokenHash).toHaveLength(64);
    await expect(createSharing(database.db, stranger).accept(invitation.token)).rejects.toThrow(AccessDeniedError);
    const unverifiedClient = { ...client, emailVerified: false };
    await createSharing(database.db, unverifiedClient).accept(invitation.token);
    await expect(createSharing(database.db, client).accept(invitation.token)).rejects.toThrow(AccessDeniedError);
    const pendingCopy = await sharing.invite(first.id, client.email);
    await sharing.revoke(first.id, { userId: client.id });
    await expect(createManagement(database.db, client.id).requireApplication(first.id, 'read')).rejects.toThrow(AccessDeniedError);
    await expect(createSharing(database.db, client).accept(invitation.token)).rejects.toThrow(AccessDeniedError);
    await expect(createSharing(database.db, client).accept(pendingCopy.token)).rejects.toThrow(AccessDeniedError);
  });

  it('rejects expired and revoked invitations and permits one concurrent acceptance', async () => {
    const { client, first, sharing } = await fixture();
    const expired = await sharing.invite(first.id, client.email);
    await database.db
      .update(invitations)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitations.id, expired.invitationId));
    await expect(createSharing(database.db, client).accept(expired.token)).rejects.toThrow(AccessDeniedError);
    const revoked = await sharing.invite(first.id, client.email);
    await sharing.revoke(first.id, { invitationId: revoked.invitationId });
    await expect(createSharing(database.db, client).accept(revoked.token)).rejects.toThrow(AccessDeniedError);
    const current = await sharing.invite(first.id, client.email);
    const outcomes = await Promise.allSettled([
      createSharing(database.db, client).accept(current.token),
      createSharing(database.db, client).accept(current.token),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
  });
});
