import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  user,
} from '@texivora/database/schema';
import {
  grantableAction,
  type ProjectAction,
  type ProjectRole,
  projectAction,
  starterTheme,
} from '@texivora/kernel';
import { and, eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { hasProjectPermission } from '../src/services/ownership';
import {
  createManagement,
  createMembers,
  createPages,
  createProjects,
  createRoles,
  createSharing,
  createThemes,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
  }),
);
const binding = await runtime.getD1Database('DB');
const { db } = createDatabase(binding);

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of (
      await readFile(new URL(filename, directory), 'utf8')
    )
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});
afterAll(() => runtime.dispose());

/** A project shared with a designer, an editor and a viewer. */
async function fixture() {
  const ids = {
    owner: crypto.randomUUID(),
    designer: crypto.randomUUID(),
    editor: crypto.randomUUID(),
    viewer: crypto.randomUUID(),
  };
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Roles test',
    })),
  );
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name: 'Roles',
  });
  const project = await createProjects(db, ids.owner).createProject(
    workspace.id,
    { name: 'Shared', description: '', start: 'web-app-with-backend' },
  );
  const roles: ProjectRole[] = ['designer', 'editor', 'viewer'];
  await db.insert(applicationGrants).values(
    roles.map((role) => ({
      applicationId: project.id,
      userId: ids[role],
      role,
    })),
  );

  return { ids, workspace, project };
}

describe('project roles', () => {
  it('lists each person their own role, and the first page to who can design', async () => {
    const { ids, project } = await fixture();
    const [first] = await createPages(db, ids.owner).listPages(
      project.id,
      project.id,
    );
    expect(first).toBeDefined();

    for (const role of ['owner', 'designer', 'editor', 'viewer'] as const) {
      const [listed] = await createManagement(db, ids[role]).listApplications();
      const app = listed?.parts.find((part) => part.id === project.id);
      expect(listed).toMatchObject({ id: project.id, role });
      // Only those who can open the editor learn which page it opens at.
      expect(app?.firstPageId).toBe(
        role === 'owner' || role === 'designer' ? first?.id : null,
      );
    }
  });

  it('lets owners and designers edit pages and the theme, but not editors or viewers', async () => {
    const { ids, project } = await fixture();
    const theme = { ...starterTheme(), colorScheme: 'dark' as const };
    const page = await createPages(db, ids.owner).createPage(
      project.id,
      project.id,
      'About',
    );

    expect(
      await createPages(db, ids.designer).savePage(
        project.id,
        project.id,
        page.id,
        1,
        { name: 'About us', document: page.document },
      ),
    ).toMatchObject({ revision: 2 });
    expect(
      await createThemes(db, ids.designer).saveTheme(project.id, 1, theme),
    ).toMatchObject({ revision: 2 });

    for (const role of ['editor', 'viewer'] as const) {
      await expect(
        createPages(db, ids[role]).getPage(project.id, project.id, page.id),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        createPages(db, ids[role]).savePage(
          project.id,
          project.id,
          page.id,
          2,
          { name: 'Taken over', document: page.document },
        ),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        createThemes(db, ids[role]).saveTheme(project.id, 2, theme),
      ).rejects.toMatchObject({ code: 'access_denied' });
      expect(
        await createThemes(db, ids[role]).getTheme(project.id),
      ).toMatchObject({ revision: 2 });
    }
  });

  it('lets content editors list the pages items link to, and only those of the project', async () => {
    const { ids, workspace, project } = await fixture();
    const about = await createPages(db, ids.owner).createPage(
      project.id,
      project.id,
      'About',
    );
    const other = await createProjects(db, ids.owner).createProject(
      workspace.id,
      { name: 'Other', description: '', start: 'web-app-with-backend' },
    );
    await createPages(db, ids.owner).createPage(
      other.id,
      other.id,
      'Elsewhere',
    );

    for (const role of ['owner', 'designer', 'editor'] as const) {
      const targets = await createPages(db, ids[role]).listLinkTargets(
        project.id,
      );

      // Only IDs, names and apps; Home and About may share a creation time.
      expect(targets).toHaveLength(2);
      expect(targets).toEqual(
        expect.arrayContaining([
          { id: project.id, name: 'Home', partId: project.id },
          { id: about.id, name: 'About', partId: project.id },
        ]),
      );
    }

    await expect(
      createPages(db, ids.viewer).listLinkTargets(project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      createPages(db, ids.editor).listLinkTargets(other.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('keeps project settings, parts and sharing with the owner', async () => {
    const { ids, project } = await fixture();

    for (const role of ['designer', 'editor', 'viewer'] as const) {
      const projects = createProjects(db, ids[role]);
      const sharing = createSharing(db, {
        id: ids[role],
        email: `${ids[role]}@example.test`,
      });
      await expect(
        projects.addPart(project.id, { kind: 'mobile' }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        projects.setCanvasView(project.id, 'overview'),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        sharing.invite(project.id, 'someone@example.test', 'designer'),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        sharing.changeRole(project.id, ids.viewer, 'designer'),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(sharing.listAccess(project.id)).rejects.toMatchObject({
        code: 'access_denied',
      });
    }
  });

  it('grants the role an invitation was sent with', async () => {
    const { ids, project } = await fixture();
    const invitedId = crypto.randomUUID();
    const email = `${invitedId}@example.test`;
    await db.insert(user).values({ id: invitedId, email, name: 'Invited' });
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });
    const { token } = await owner.invite(project.id, email, 'editor');

    expect((await owner.listAccess(project.id)).pending).toMatchObject([
      { email, role: 'editor' },
    ]);
    await createSharing(db, { id: invitedId, email }).accept(token);
    expect((await owner.listAccess(project.id)).grants).toContainEqual(
      expect.objectContaining({ userId: invitedId, role: 'editor' }),
    );
  });

  it('refuses to invite someone who already has access', async () => {
    const { ids, project } = await fixture();
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });

    await expect(
      owner.invite(project.id, `${ids.editor}@EXAMPLE.test`, 'designer'),
    ).rejects.toMatchObject({ code: 'already_shared' });
    expect((await owner.listAccess(project.id)).pending).toEqual([]);
  });

  it('lets only the newest invitation to the same person be accepted', async () => {
    const { ids, project } = await fixture();
    const invitedId = crypto.randomUUID();
    const email = `${invitedId}@example.test`;
    await db.insert(user).values({ id: invitedId, email, name: 'Invited' });
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });
    const invited = createSharing(db, { id: invitedId, email });
    const first = await owner.invite(project.id, email, 'designer');
    const second = await owner.invite(project.id, email, 'viewer');

    expect((await owner.listAccess(project.id)).pending).toMatchObject([
      { email, role: 'viewer' },
    ]);
    await expect(invited.accept(first.token)).rejects.toMatchObject({
      code: 'access_denied',
    });
    await invited.accept(second.token);
    expect((await owner.listAccess(project.id)).grants).toContainEqual(
      expect.objectContaining({ userId: invitedId, role: 'viewer' }),
    );
  });

  it('reads a grant from before roles as a viewer', async () => {
    const { ids, project } = await fixture();
    const clientId = crypto.randomUUID();
    await db.insert(user).values({
      id: clientId,
      email: `${clientId}@example.test`,
      name: 'Client',
    });
    await binding
      .prepare(
        "INSERT INTO application_grants (application_id, user_id, role) VALUES (?, ?, 'client')",
      )
      .bind(project.id, clientId)
      .run();
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });

    const [listed] = await createManagement(db, clientId).listApplications();
    expect(listed).toMatchObject({ id: project.id, role: 'viewer' });
    expect((await owner.listAccess(project.id)).grants).toContainEqual(
      expect.objectContaining({ userId: clientId, role: 'viewer' }),
    );
    expect(await createThemes(db, clientId).getTheme(project.id)).toMatchObject(
      { revision: 1 },
    );
    await expect(
      createThemes(db, clientId).saveTheme(project.id, 1, starterTheme()),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('changes a role with an audit, and a lowered role stops the next write', async () => {
    const { ids, project } = await fixture();
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });
    const designerPages = createPages(db, ids.designer);
    const page = await designerPages.getPage(
      project.id,
      project.id,
      project.id,
    );

    await owner.changeRole(project.id, ids.designer, 'viewer');

    await expect(
      designerPages.savePage(
        project.id,
        project.id,
        project.id,
        page.revision,
        {
          name: 'Home',
          document: page.document,
        },
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(
      await db
        .select({ role: applicationGrants.role })
        .from(applicationGrants)
        .where(
          and(
            eq(applicationGrants.applicationId, project.id),
            eq(applicationGrants.userId, ids.designer),
          ),
        ),
    ).toEqual([{ role: 'viewer' }]);
    expect(
      await db
        .select({ operation: auditEvents.operation })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, project.id),
            eq(auditEvents.operation, 'access.role_changed'),
          ),
        ),
    ).toHaveLength(1);
  });

  it('refuses to change the role of someone the project is not shared with', async () => {
    const { ids, project } = await fixture();
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });

    await expect(
      owner.changeRole(project.id, crypto.randomUUID(), 'designer'),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('takes a member out of the workspace with all of their access', async () => {
    const { ids, workspace, project } = await fixture();
    const other = await fixture();
    const members = createMembers(db, ids.owner);
    const second = await createProjects(db, ids.owner).createProject(
      workspace.id,
      { name: 'Second', description: '', start: 'web-app-with-backend' },
    );
    const { token } = await createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    }).invite(second.id, `${ids.editor}@example.test`, 'designer');
    const designs = {
      id: project.id,
      name: 'Shared',
      role: 'editor',
      ownRole: null,
    };
    // What they can open in another workspace is not this owner's to take.
    await db.insert(applicationGrants).values({
      applicationId: other.project.id,
      userId: ids.editor,
      role: 'viewer',
    });
    const elsewhere = await createProjects(db, other.ids.owner).createProject(
      other.workspace.id,
      { name: 'Elsewhere', description: '', start: 'web-app-with-backend' },
    );
    const otherInvitation = await createSharing(db, {
      id: other.ids.owner,
      email: `${other.ids.owner}@example.test`,
    }).invite(elsewhere.id, `${ids.editor}@example.test`, 'viewer');

    expect(await members.listMembers(workspace.id)).toHaveLength(4);
    expect(await members.listMembers(workspace.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: ids.owner, isOwner: true, projects: [] }),
        expect.objectContaining({
          id: ids.editor,
          isOwner: false,
          projects: [designs],
        }),
      ]),
    );

    // Only the owner sees and removes members, and only of their workspace.
    for (const actor of [ids.designer, other.ids.owner]) {
      const denied = { code: 'access_denied' };
      const outsider = createMembers(db, actor);
      await expect(outsider.listMembers(workspace.id)).rejects.toMatchObject(
        denied,
      );
      await expect(
        outsider.removeMember(workspace.id, ids.editor),
      ).rejects.toMatchObject(denied);
    }

    for (const id of [ids.owner, other.ids.editor]) {
      await expect(
        members.removeMember(workspace.id, id),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }

    await members.removeMember(workspace.id, ids.editor);
    expect(await members.listMembers(workspace.id)).toHaveLength(3);
    expect(
      await createManagement(db, ids.editor).listApplications(),
    ).toMatchObject([{ id: other.project.id }]);
    const removed = createSharing(db, {
      id: ids.editor,
      email: `${ids.editor}@example.test`,
    });
    await expect(removed.accept(token)).rejects.toMatchObject({
      code: 'access_denied',
    });
    await removed.accept(otherInvitation.token);
    expect(
      await createMembers(db, other.ids.owner).listMembers(other.workspace.id),
    ).toHaveLength(5);
    expect(
      await db
        .select({ memberId: auditEvents.memberId })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.workspaceId, workspace.id),
            eq(auditEvents.operation, 'workspace.member_removed'),
          ),
        ),
    ).toEqual([{ memberId: ids.editor }]);
  });

  it('keeps the role and recipient of a sent invitation fixed', async () => {
    const { ids, project } = await fixture();
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });
    const { invitationId } = await owner.invite(
      project.id,
      'fixed@example.test',
      'viewer',
    );

    for (const change of [
      "role = 'designer'",
      "email = 'other@example.test'",
    ]) {
      await expect(
        binding
          .prepare(`UPDATE invitations SET ${change} WHERE id = ?`)
          .bind(invitationId)
          .run(),
      ).rejects.toThrow(/invitation_identity_immutable/);
    }
  });

  it('rejects a role the database does not know', async () => {
    const { ids, project } = await fixture();

    await expect(
      binding
        .prepare(
          'INSERT INTO invitations (id, application_id, email, role, token_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          crypto.randomUUID(),
          project.id,
          `${ids.viewer}@example.test`,
          'client',
          crypto.randomUUID(),
          Date.now() + 60_000,
        )
        .run(),
    ).rejects.toThrow(/invitations_role/);
  });
});

/** What a write batch lets someone do, asked of the database itself. */
async function writable(actorId: string, projectId: string) {
  const allowed: ProjectAction[] = [];

  for (const action of projectAction.options) {
    const [found] = await db.all<{ allowed: number }>(
      sql`SELECT ${hasProjectPermission(actorId, projectId, action)} AS allowed`,
    );

    if (found?.allowed) {
      allowed.push(action);
    }
  }

  return allowed;
}

describe('roles of a workspace', () => {
  const writer = {
    name: 'Writer',
    startsWith: 'nothing' as const,
    rules: [{ action: 'theme.edit', allows: true }],
  };

  it('gives exactly what the role says, for reads, writes and Studio alike', async () => {
    const { ids, workspace, project } = await fixture();
    const owner = createSharing(db, { id: ids.owner, email: 'owner' });
    const roles = createRoles(db, ids.owner);
    const { id: roleId } = await roles.createRole(workspace.id, writer);
    const theme = starterTheme();

    await owner.changeRole(project.id, ids.viewer, roleId);
    expect(await writable(ids.viewer, project.id)).toEqual([
      'project.view',
      'theme.edit',
    ]);
    expect(await createManagement(db, ids.viewer).listApplications()).toEqual([
      expect.objectContaining({
        role: 'viewer',
        actions: ['project.view', 'theme.edit'],
      }),
    ]);
    await createThemes(db, ids.viewer).saveTheme(project.id, 1, theme);
    await expect(
      createPages(db, ids.viewer).listPages(project.id, project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });

    // A change counts at once for everyone who has the role.
    await roles.updateRole(workspace.id, roleId, {
      name: 'Writer',
      startsWith: 'everything',
      rules: [{ action: 'theme.edit', allows: false }],
    });
    const all = projectAction.options.filter(
      (action) =>
        action === 'project.view' ||
        (action !== 'theme.edit' && grantableAction.safeParse(action).success),
    );
    expect(await writable(ids.viewer, project.id)).toEqual(all);
    await expect(
      createThemes(db, ids.viewer).saveTheme(project.id, 2, theme),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(
      await createPages(db, ids.viewer).listPages(project.id, project.id),
    ).toHaveLength(1);

    // Another role than their own leaves nothing of the old one.
    await owner.changeRole(project.id, ids.viewer, 'editor');
    expect(await writable(ids.viewer, project.id)).toEqual([
      'project.view',
      'items.edit',
    ]);
  });

  it('checks writes of the roles that every workspace has as reads', async () => {
    const { ids, project } = await fixture();

    for (const role of ['owner', 'designer', 'editor', 'viewer'] as const) {
      const [listed] = await createManagement(db, ids[role]).listApplications();
      expect(await writable(ids[role], project.id)).toEqual(listed?.actions);
    }
  });

  it('comes with an invitation, and cannot be deleted while someone has it', async () => {
    const { ids, workspace, project } = await fixture();
    const email = `${crypto.randomUUID()}@example.test`;
    const invitedId = crypto.randomUUID();
    await db.insert(user).values({ id: invitedId, email, name: 'Invited' });
    const owner = createSharing(db, { id: ids.owner, email: 'owner' });
    const members = createMembers(db, ids.owner);
    const roles = createRoles(db, ids.owner);
    const { id: roleId } = await roles.createRole(workspace.id, writer);
    const ownRole = { id: roleId, name: 'Writer' };

    const { token } = await owner.invite(project.id, email, roleId);
    expect((await owner.listAccess(project.id)).pending).toMatchObject([
      { email, ownRole },
    ]);
    await expect(roles.deleteRole(workspace.id, roleId)).rejects.toMatchObject({
      code: 'role_failed',
    });

    await createSharing(db, { id: invitedId, email }).accept(token);
    expect(await writable(invitedId, project.id)).toEqual([
      'project.view',
      'theme.edit',
    ]);
    await expect(roles.deleteRole(workspace.id, roleId)).rejects.toMatchObject({
      code: 'role_failed',
    });

    expect(await members.listMembers(workspace.id)).toContainEqual(
      expect.objectContaining({
        id: invitedId,
        projects: [expect.objectContaining({ name: 'Shared', ownRole })],
      }),
    );

    await owner.revoke(project.id, { userId: invitedId });
    await roles.deleteRole(workspace.id, roleId);
    expect(await roles.listRoles(workspace.id)).toEqual([]);
  });

  it('lets who publishes read the pages, and not change them', async () => {
    const { ids, workspace, project } = await fixture();
    const { id: roleId } = await createRoles(db, ids.owner).createRole(
      workspace.id,
      {
        name: 'Publisher',
        startsWith: 'nothing',
        rules: [{ action: 'site.publish', allows: true }],
      },
    );
    await createSharing(db, { id: ids.owner, email: 'owner' }).changeRole(
      project.id,
      ids.viewer,
      roleId,
    );
    const page = await createPages(db, ids.owner).getPage(
      project.id,
      project.id,
      project.id,
    );
    const pages = createPages(db, ids.viewer);
    const [home] = await pages.listPages(project.id, project.id);

    expect(home).toMatchObject({ name: 'Home', revision: 1 });
    await expect(
      pages.savePage(project.id, project.id, project.id, 1, {
        name: 'Taken over',
        document: page.document,
      }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      createPages(db, ids.editor).listPages(project.id, project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('refuses a name that is taken', async () => {
    const { ids, workspace } = await fixture();
    const roles = createRoles(db, ids.owner);
    await roles.createRole(workspace.id, writer);

    for (const name of ['writer', 'Designer']) {
      await expect(
        roles.createRole(workspace.id, { ...writer, name }),
      ).rejects.toMatchObject({ code: 'role_failed' });
    }
  });

  it('keeps the roles of a workspace to its owner, and out of other workspaces', async () => {
    const { ids, workspace, project } = await fixture();
    const other = await fixture();
    const { id: roleId } = await createRoles(db, ids.owner).createRole(
      workspace.id,
      writer,
    );
    const elsewhere = createRoles(db, other.ids.owner);
    const sharing = createSharing(db, { id: other.ids.owner, email: 'other' });
    const denied = { code: 'access_denied' };

    for (const actorId of [ids.designer, other.ids.owner]) {
      const roles = createRoles(db, actorId);
      await expect(roles.listRoles(workspace.id)).rejects.toMatchObject(denied);
      await expect(
        roles.createRole(workspace.id, { ...writer, name: 'Mine' }),
      ).rejects.toMatchObject(denied);
      await expect(
        roles.updateRole(workspace.id, roleId, writer),
      ).rejects.toMatchObject(denied);
      await expect(
        roles.deleteRole(workspace.id, roleId),
      ).rejects.toMatchObject(denied);
    }

    // Their own workspace, but a role of the first one.
    expect(await elsewhere.listRoles(other.workspace.id)).toEqual([]);
    await expect(
      elsewhere.updateRole(other.workspace.id, roleId, writer),
    ).rejects.toMatchObject(denied);
    await expect(
      elsewhere.deleteRole(other.workspace.id, roleId),
    ).rejects.toMatchObject(denied);
    await expect(
      sharing.changeRole(other.project.id, other.ids.viewer, roleId),
    ).rejects.toMatchObject(denied);
    await expect(
      sharing.invite(other.project.id, 'new@example.test', roleId),
    ).rejects.toMatchObject(denied);

    // Even a grant that names it by mistake gives nothing.
    await db
      .update(applicationGrants)
      .set({ roleId })
      .where(eq(applicationGrants.applicationId, other.project.id));
    expect(await writable(other.ids.designer, other.project.id)).toEqual([]);
    await expect(
      createPages(db, other.ids.designer).listPages(
        other.project.id,
        other.project.id,
      ),
    ).rejects.toMatchObject(denied);
    expect(await writable(ids.designer, project.id)).toContain('pages.edit');
  });
});
