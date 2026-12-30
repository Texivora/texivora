import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import * as schema from '@texivora/database/schema';
import {
  applicationGrants,
  applications,
  auditEvents,
  authRateLimits,
  invitations,
  mutationChecks,
  session,
  user,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { createAuthPolicy } from '../src/auth/policy';
import { createAuthRateLimitStorage } from '../src/auth/rate-limit';
import { createSignupPolicy } from '../src/auth/signup-policy';
import { commitMutation, createManagement, createSharing } from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
  }),
);
const binding = await runtime.getD1Database('DB');
const database = createDatabase(binding);
const db = database.db;

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});
afterAll(async () => {
  try {
    expect(await db.select().from(mutationChecks)).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});

async function fixture() {
  const owner = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Owner',
    emailVerified: false,
  };
  const client = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Client',
    emailVerified: false,
  };
  const stranger = {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    name: 'Stranger',
    emailVerified: false,
  };
  await db.insert(user).values([owner, client, stranger]);
  const management = createManagement(db, owner.id);
  const workspace = await management.saveWorkspace({ name: 'Workspace' });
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

  return {
    owner,
    client,
    stranger,
    workspace,
    first,
    sibling,
    management,
    sharing: createSharing(db, owner),
  };
}

async function failAudit(operation: string, action: () => Promise<void>) {
  await db.run(
    sql.raw(
      `CREATE TRIGGER test_audit_failure BEFORE INSERT ON audit_events WHEN NEW.operation = '${operation}' BEGIN SELECT RAISE(ABORT, 'test_audit_failure'); END`,
    ),
  );

  try {
    await action();
  } finally {
    await db.run(sql`DROP TRIGGER test_audit_failure`);
  }
}

describe('D1 tenant authorization and atomic writes', () => {
  it('limits clients to granted applications and denies sibling reads, writes, workspace and sharing access', async () => {
    const { client, stranger, workspace, first, sibling, sharing } =
      await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    await createSharing(db, client).accept(invitation.token);
    const clientManagement = createManagement(db, client.id);
    expect(await clientManagement.listWorkspaces()).toEqual([]);
    expect(
      (await clientManagement.listApplications()).map((record) => record.id),
    ).toEqual([first.id]);
    await expect(
      clientManagement.requireApplication(sibling.id, 'workspace.viewProject'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.saveApplication(
        workspace.id,
        { name: 'Attack', description: '', externalUrl: '' },
        first.id,
      ),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.deleteWorkspace(workspace.id),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      createSharing(db, client).listAccess(first.id),
    ).rejects.toThrow(AccessDeniedError);
    expect(await createManagement(db, stranger.id).listApplications()).toEqual(
      [],
    );
  });

  it('scopes settings searches and treats wildcard characters literally', async () => {
    const { workspace, management, client } = await fixture();
    const foreign = await fixture();
    await management.saveWorkspace({ name: 'Literal %_ marker' }, workspace.id);
    await management.saveApplication(workspace.id, {
      name: 'Literal %_ app',
      description: '',
      externalUrl: '',
    });
    expect(await management.listWorkspaces('%_')).toHaveLength(1);
    expect(
      await management.searchManagedApplications('%_', workspace.id),
    ).toHaveLength(1);
    expect(
      await management.searchManagedApplications('', foreign.workspace.id),
    ).toEqual([]);
    expect(
      await createManagement(db, client.id).searchManagedApplications(),
    ).toEqual([]);
  });

  it('rechecks authorization in the batch and leaves no partial mutation or guard rows', async () => {
    const { workspace } = await fixture();
    await expect(
      commitMutation(db, sql`0`, [
        db
          .update(workspaces)
          .set({ name: 'Attack' })
          .where(eq(workspaces.id, workspace.id)),
      ]),
    ).rejects.toThrow(AccessDeniedError);
    expect(
      (
        await db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace.id))
      )[0]?.name,
    ).toBe('Workspace');
    expect(await db.select().from(mutationChecks)).toEqual([]);
  });

  it('rolls workspace creation and application changes back when audit insertion fails', async () => {
    const { owner, workspace, first, management } = await fixture();
    await failAudit('workspace.created', async () => {
      await expect(
        management.saveWorkspace({ name: 'Must roll back' }),
      ).rejects.toThrow();
      expect(await management.listWorkspaces()).toHaveLength(1);
    });
    await failAudit('application.updated', async () => {
      await expect(
        management.saveApplication(
          workspace.id,
          { name: 'Must roll back', description: '', externalUrl: '' },
          first.id,
        ),
      ).rejects.toThrow();
      expect(
        (await management.requireApplication(first.id, 'workspace.viewProject'))
          .name,
      ).toBe('First');
    });
    expect(
      (
        await db
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.actorId, owner.id))
      ).every((event) => event.executionId.length > 0),
    ).toBe(true);
  });

  it('soft-deletes workspaces, revokes invitations and grants, denies stale access and preserves audit', async () => {
    const { client, workspace, first, management, sharing } = await fixture();
    const accepted = await sharing.invite(first.id, client.email, 'viewer');
    await createSharing(db, client).accept(accepted.token);
    const invited = { id: crypto.randomUUID(), email: 'pending@example.test' };
    await db.insert(user).values({ ...invited, name: 'Pending' });
    const pending = await sharing.invite(first.id, invited.email, 'viewer');
    await management.deleteWorkspace(workspace.id);
    expect(await management.listApplications()).toEqual([]);
    expect(await createManagement(db, client.id).listApplications()).toEqual(
      [],
    );
    await expect(
      createSharing(db, invited).accept(pending.token),
    ).rejects.toThrow(AccessDeniedError);
    expect(
      await db
        .select()
        .from(applicationGrants)
        .where(eq(applicationGrants.applicationId, first.id)),
    ).toEqual([]);
    expect(
      (
        await db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace.id))
      )[0]?.deletedAt,
    ).toBeInstanceOf(Date);
    expect(
      (
        await db
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.workspaceId, workspace.id))
      ).some((event) => event.operation === 'workspace.deleted'),
    ).toBe(true);
  });

  it('rolls deletion and grant revocation back on audit failure', async () => {
    const { client, workspace, first, management, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    await createSharing(db, client).accept(invitation.token);
    await failAudit('workspace.deleted', async () => {
      await expect(management.deleteWorkspace(workspace.id)).rejects.toThrow();
      expect(
        (await management.requireWorkspaceOwner(workspace.id)).deletedAt,
      ).toBeNull();
      expect(
        await createManagement(db, client.id).listApplications(),
      ).toHaveLength(1);
    });
  });

  it('serializes concurrent redemption and workspace deletion without leaving grants', async () => {
    const { client, first, workspace, management, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    await Promise.allSettled([
      createSharing(db, client).accept(invitation.token),
      management.deleteWorkspace(workspace.id),
    ]);
    expect(
      await db
        .select()
        .from(applicationGrants)
        .where(eq(applicationGrants.applicationId, first.id)),
    ).toEqual([]);
    expect(await createManagement(db, client.id).listApplications()).toEqual(
      [],
    );
    expect(
      (
        await db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace.id))
      )[0]?.deletedAt,
    ).toBeInstanceOf(Date);
  });

  it('binds invitations to stored recipients, stores only token hashes and accepts once concurrently', async () => {
    const { client, stranger, first, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    const [stored] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.id, invitation.invitationId));
    expect(stored?.tokenHash).toHaveLength(64);
    expect(stored?.tokenHash).not.toBe(invitation.token);
    await expect(
      createSharing(db, { id: stranger.id, email: client.email }).accept(
        invitation.token,
      ),
    ).rejects.toThrow(AccessDeniedError);
    const results = await Promise.allSettled([
      createSharing(db, client).accept(invitation.token),
      createSharing(createDatabase(binding).db, client).accept(
        invitation.token,
      ),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    await expect(
      createSharing(db, client).accept(invitation.token),
    ).rejects.toThrow(AccessDeniedError);
  });

  it('rejects expired/revoked invitations and revoked grants', async () => {
    const { client, first, sharing } = await fixture();
    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    const { findOpenInvitation, hashInvitationToken } = await import(
      './helpers'
    );
    await db.insert(invitations).values({
      id: crypto.randomUUID(),
      applicationId: first.id,
      email: client.email,
      tokenHash: await hashInvitationToken(token),
      expiresAt: new Date(0),
    });
    await expect(createSharing(db, client).accept(token)).rejects.toThrow(
      AccessDeniedError,
    );
    const revoked = await sharing.invite(first.id, client.email, 'viewer');
    expect(await findOpenInvitation(db, revoked.token)).toEqual({
      email: client.email,
    });
    await sharing.revoke(first.id, { invitationId: revoked.invitationId });
    await expect(
      createSharing(db, client).accept(revoked.token),
    ).rejects.toThrow(AccessDeniedError);
    expect(await findOpenInvitation(db, revoked.token)).toBeNull();
    const accepted = await sharing.invite(first.id, client.email, 'viewer');
    await createSharing(db, client).accept(accepted.token);
    await sharing.revoke(first.id, { userId: client.id });
    expect(await createManagement(db, client.id).listApplications()).toEqual(
      [],
    );
  });

  it('rolls invitation acceptance back if audit fails, allowing a later retry', async () => {
    const { client, first, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    await failAudit('invitation.accepted', async () => {
      await expect(
        createSharing(db, client).accept(invitation.token),
      ).rejects.toThrow();
      expect(
        await db
          .select()
          .from(applicationGrants)
          .where(eq(applicationGrants.applicationId, first.id)),
      ).toEqual([]);
      expect(
        (
          await db
            .select()
            .from(invitations)
            .where(eq(invitations.id, invitation.invitationId))
        )[0]?.acceptedAt,
      ).toBeNull();
    });
    await expect(
      createSharing(db, client).accept(invitation.token),
    ).resolves.toEqual({ applicationId: first.id });
  });

  it('restricts images to owners and rolls pointer updates back on audit failure', async () => {
    const { client, workspace, management } = await fixture();
    expect(
      await management.setWorkspaceImage(workspace.id, 'first'),
    ).toBeNull();
    expect(await management.setWorkspaceImage(workspace.id, 'second')).toBe(
      'first',
    );
    await expect(
      createManagement(db, client.id).setWorkspaceImage(workspace.id, 'attack'),
    ).rejects.toThrow(AccessDeniedError);
    await failAudit('workspace.image_removed', async () => {
      await expect(
        management.setWorkspaceImage(workspace.id, null),
      ).rejects.toThrow();
      expect(
        (await management.requireWorkspaceOwner(workspace.id)).imageKey,
      ).toBe('second');
    });
    expect(await management.setWorkspaceImage(workspace.id, null)).toBe(
      'second',
    );
  });

  it('lets owners choose icons while clients can only see them', async () => {
    const { client, first, sibling, management, sharing } = await fixture();
    const invitation = await sharing.invite(first.id, client.email, 'viewer');
    await createSharing(db, client).accept(invitation.token);
    const clientManagement = createManagement(db, client.id);

    function read() {
      return management.requireApplication(first.id, 'workspace.manageProject');
    }

    async function icon() {
      return (await clientManagement.listApplications())[0]?.icon;
    }

    expect(await icon()).toMatchObject({ source: 'favicon', url: null });
    await expect(
      management.setApplicationIconSource(first.id, 'upload'),
    ).rejects.toThrow(AccessDeniedError);
    await management.setApplicationFavicon(await read(), 'a/site');
    expect((await icon())?.url).toContain('source=favicon&v=site');
    await management.setApplicationUpload(await read(), 'a/mine');
    expect((await icon())?.url).toContain('source=upload&v=mine');
    await management.setApplicationIconSource(first.id, 'monogram');
    expect(await icon()).toMatchObject({ source: 'monogram', url: null });
    await management.setApplicationMonogram(first.id, '#2563eb');
    expect(await icon()).toMatchObject({
      source: 'monogram',
      url: null,
      monogramColor: '#2563eb',
    });

    for (const color of ['red', '#2563EB', '#fff', 'url(x)', 1]) {
      await expect(
        management.setApplicationMonogram(first.id, color),
      ).rejects.toThrow();
    }

    await management.setApplicationIconSource(first.id, 'upload');
    expect((await icon())?.url).toContain('v=mine');
    expect((await icon())?.monogramColor).toBe('#2563eb');
    await management.setApplicationMonogram(first.id, null);
    expect((await icon())?.monogramColor).toBeNull();
    await management.setApplicationIconSource(first.id, 'upload');

    await failAudit('application.icon_removed', async () => {
      const current = await read();
      await expect(
        management.setApplicationUpload(current, null),
      ).rejects.toThrow();
      expect((await read()).iconKey).toBe('a/mine');
    });

    const stale = await read();
    expect(await management.setApplicationUpload(stale, null)).toBe('a/mine');
    await expect(
      management.setApplicationUpload(stale, 'a/late'),
    ).rejects.toThrow(AccessDeniedError);
    expect((await icon())?.source).toBe('favicon');

    const current = await read();
    await expect(
      clientManagement.requireApplication(sibling.id, 'workspace.viewProject'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.requireApplication(first.id, 'workspace.manageProject'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.setApplicationIconSource(first.id, 'monogram'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.setApplicationMonogram(first.id, '#000000'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.setApplicationUpload(current, 'attack'),
    ).rejects.toThrow(AccessDeniedError);
    await expect(
      clientManagement.setApplicationFavicon(current, 'attack'),
    ).rejects.toThrow(AccessDeniedError);

    await management.saveApplication(
      first.workspaceId,
      { name: 'First', description: '', externalUrl: 'https://example.org' },
      first.id,
    );
    expect(await icon()).toMatchObject({ source: 'favicon', url: null });
  });

  it('enforces append-only audit, immutable scope and matching audit foreign keys', async () => {
    const { workspace, first, management, owner } = await fixture();
    const foreign = await fixture();
    await expect(
      db.update(auditEvents).set({ operation: 'tampered' }),
    ).rejects.toThrow();
    await expect(db.delete(auditEvents)).rejects.toThrow();
    await expect(
      db
        .update(applications)
        .set({ workspaceId: foreign.workspace.id })
        .where(eq(applications.id, first.id)),
    ).rejects.toThrow();
    await expect(
      db
        .update(workspaces)
        .set({ ownerId: foreign.owner.id })
        .where(eq(workspaces.id, workspace.id)),
    ).rejects.toThrow();
    await expect(
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: owner.id,
        workspaceId: foreign.workspace.id,
        applicationId: first.id,
        operation: 'invalid',
        executionId: crypto.randomUUID(),
      }),
    ).rejects.toThrow();
    await management.saveApplication(
      workspace.id,
      { name: 'updated', description: 'sensitive-sentinel', externalUrl: '' },
      first.id,
    );
    expect(JSON.stringify(await db.select().from(auditEvents))).not.toContain(
      'sensitive-sentinel',
    );
  });
});

describe('D1 durable auth limits', () => {
  it('propagates database failures instead of allowing authentication', async () => {
    await db.run(
      sql`CREATE TRIGGER test_rate_failure BEFORE INSERT ON auth_rate_limits BEGIN SELECT RAISE(ABORT, 'test_rate_failure'); END`,
    );

    try {
      await expect(
        createAuthRateLimitStorage(db, 'failure-secret').consume(
          crypto.randomUUID(),
          { max: 1, window: 60 },
        ),
      ).rejects.toThrow();
    } finally {
      await db.run(sql`DROP TRIGGER test_rate_failure`);
    }
  });
  it('permits exactly the configured count across concurrent independent clients and preserves hashed keys', async () => {
    const key = `${crypto.randomUUID()}:198.51.100.42:/sign-in/email`;
    const first = createAuthRateLimitStorage(db, 'test-secret');
    const second = createAuthRateLimitStorage(
      createDatabase(binding).db,
      'test-secret',
    );
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        (index % 2 ? first : second).consume(key, { window: 60, max: 5 }),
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
    const records = await db.select().from(authRateLimits);
    expect(
      records.every((record) => /^[a-f0-9]{64}$/.test(record.keyHash)),
    ).toBe(true);
    expect(JSON.stringify(records)).not.toContain('198.51.100.42');
    expect(
      await createAuthRateLimitStorage(db, 'test-secret').consume(key, {
        window: 60,
        max: 5,
      }),
    ).toMatchObject({ allowed: false });
  });

  it('resets expired windows, isolates endpoints and rejects invalid rules', async () => {
    const store = createAuthRateLimitStorage(db, 'expiry-secret');
    const key = crypto.randomUUID();
    expect(await store.consume(key, { max: 1, window: 60 })).toMatchObject({
      allowed: true,
    });
    expect(await store.consume(key, { max: 1, window: 60 })).toMatchObject({
      allowed: false,
    });
    expect(
      await store.consume(`${key}:other`, { max: 1, window: 60 }),
    ).toMatchObject({ allowed: true });
    await db.update(authRateLimits).set({ expiresAt: new Date(0) });
    expect(await store.consume(key, { max: 1, window: 60 })).toMatchObject({
      allowed: true,
    });
    await expect(store.consume(key, { max: 0, window: 60 })).rejects.toThrow();
  });
});

describe('invitation-only sign-up', () => {
  it('admits only the owner and holders of a live invitation for that email', async () => {
    const { first, sharing } = await fixture();
    const ownerEmail = `${crypto.randomUUID()}@example.test`;
    const auth = betterAuth({
      ...createAuthPolicy('https://studio.example.test'),
      secret: 'integration-test-secret-at-least-thirty-two-characters',
      database: drizzleAdapter(db, {
        provider: 'sqlite',
        schema,
        transaction: false,
      }),
      emailAndPassword: { enabled: true, requireEmailVerification: false },
      databaseHooks: createSignupPolicy(db, {
        SIGNUP_MODE: 'invited',
        SIGNUP_OWNER_EMAIL: ownerEmail,
      }),
      logger: { disabled: true },
    });

    async function signUp(email: string, token?: string) {
      const response = await auth.handler(
        new Request('https://studio.example.test/api/auth/sign-up/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://studio.example.test',
            ...(token ? { 'x-invitation-token': token } : {}),
          },
          body: JSON.stringify({
            name: 'Sign-up test',
            email,
            password: 'Local-test-password-123!',
          }),
        }),
      );

      return response.status;
    }

    const invited = `${crypto.randomUUID()}@example.test`;
    const invitation = await sharing.invite(first.id, invited, 'viewer');
    expect(await signUp(invited)).toBe(403);
    expect(await signUp(invited, 'wrong-token')).toBe(403);
    expect(await signUp('other@example.test', invitation.token)).toBe(403);
    expect(await signUp(invited.toUpperCase(), invitation.token)).toBe(200);
    expect(await signUp(ownerEmail)).toBe(200);
    const revokedEmail = `${crypto.randomUUID()}@example.test`;
    const revoked = await sharing.invite(first.id, revokedEmail, 'viewer');
    await sharing.revoke(first.id, { invitationId: revoked.invitationId });
    expect(await signUp(revokedEmail, revoked.token)).toBe(403);
    expect(
      await db.select().from(user).where(eq(user.email, revokedEmail)),
    ).toEqual([]);
  });
});

describe('D1 session lifecycle', () => {
  it('uses secure host-only cookies and immediately rejects revoked and expired sessions', async () => {
    const auth = betterAuth({
      ...createAuthPolicy('https://studio.example.test'),
      secret: 'integration-test-secret-at-least-thirty-two-characters',
      database: drizzleAdapter(db, {
        provider: 'sqlite',
        schema,
        transaction: false,
      }),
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
      const token = cookies.find((cookie) =>
        cookie.startsWith('__Secure-better-auth.session_token='),
      );
      expect(token).toMatch(/; HttpOnly/i);
      expect(token).toMatch(/; Secure/i);
      expect(token).toMatch(/; SameSite=Lax/i);
      expect(token).not.toMatch(/; Domain=/i);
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
    await db
      .update(session)
      .set({ expiresAt: new Date(0) })
      .where(eq(session.id, expired.current?.session.id ?? ''));
    expect(await auth.api.getSession({ headers: expired.headers })).toBeNull();
  });
});
