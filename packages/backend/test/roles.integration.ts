import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  user,
  workspaces,
} from '@texivora/database/schema';
import { starterTheme } from '@texivora/kernel';
import { server as permissionsServer } from '@texivora/permissions-plugin/server';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createDomains,
  createManagement,
  createMembers,
  createPages,
  createPluginServers,
  createProjects,
  createRole,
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
  const roles = ['designer', 'editor', 'viewer'] as const;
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
      expect(listed).toMatchObject({
        id: project.id,
        isOwner: role === 'owner',
      });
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
    expect(listed).toMatchObject({
      id: project.id,
      actions: ['workspace.viewProject'],
    });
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

  it('allows what a role of the workspace says, until it changes', async () => {
    const { ids, workspace, project } = await fixture();
    const { runForWorkspace } = createPluginServers(db, ids.owner);
    const save = (input: object) =>
      runForWorkspace(workspace.id, permissionsServer.id, {
        kind: 'action',
        name: 'saveRole',
        input,
      });
    const role = {
      name: 'Writer',
      startsWith: 'nothing' as const,
      except: ['editor.editPages'],
    };
    const id = await createRole(db, ids.owner, workspace.id, role);
    const owner = createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    });
    const addPage = () =>
      createPages(db, ids.viewer).createPage(
        project.id,
        project.id,
        crypto.randomUUID().slice(0, 8),
      );
    await expect(addPage()).rejects.toMatchObject({ code: 'access_denied' });
    await owner.changeRole(project.id, ids.viewer, id);
    await addPage();
    expect((await owner.listAccess(project.id)).grants).toContainEqual(
      expect.objectContaining({ userId: ids.viewer, role: id }),
    );
    const [listed] = await createManagement(db, ids.viewer).listApplications();
    expect(listed?.actions).toEqual(
      expect.arrayContaining(['workspace.viewProject', 'editor.editPages']),
    );
    expect(listed?.actions).toHaveLength(2);

    // It counts at once for everyone who has it.
    await save({ ...role, id, except: ['theme.edit'] });
    await expect(addPage()).rejects.toMatchObject({ code: 'access_denied' });
    await save({ ...role, id, startsWith: 'everything' });
    await expect(addPage()).rejects.toMatchObject({ code: 'access_denied' });
    await createThemes(db, ids.viewer).saveTheme(project.id, 1, starterTheme());
    // No role gives someone what belongs to the owner.
    await expect(
      createProjects(db, ids.viewer).addPart(project.id, { kind: 'mobile' }),
    ).rejects.toMatchObject({ code: 'access_denied' });

    // Without the role, they can't even open the project.
    await runForWorkspace(workspace.id, permissionsServer.id, {
      kind: 'action',
      name: 'deleteRole',
      input: { id },
    });
    await expect(
      createThemes(db, ids.viewer).getTheme(project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(await createManagement(db, ids.viewer).listApplications()).toEqual(
      [],
    );
  });

  it('keeps the roles of a workspace to its owner, and to that workspace', async () => {
    const { ids, workspace } = await fixture();
    const other = await fixture();
    const role = {
      name: 'Everything',
      startsWith: 'everything' as const,
      except: [],
    };
    const id = await createRole(db, ids.owner, workspace.id, role);

    for (const actorId of [ids.designer, other.ids.owner]) {
      await expect(
        createRole(db, actorId, workspace.id, { ...role, name: 'Mine' }),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }

    // In another workspace it is no role, and lets nobody in.
    await createSharing(db, {
      id: other.ids.owner,
      email: `${other.ids.owner}@example.test`,
    }).changeRole(other.project.id, other.ids.designer, id);
    await expect(
      createThemes(db, other.ids.designer).getTheme(other.project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      createPluginServers(db, other.ids.owner).runForWorkspace(
        other.workspace.id,
        permissionsServer.id,
        { kind: 'action', name: 'saveRole', input: { ...role, id } },
      ),
    ).rejects.toMatchObject({ code: 'plugin_refused' });
  });

  it('says why a role can’t have a name that is taken', async () => {
    const { ids, workspace } = await fixture();

    await expect(
      createRole(db, ids.owner, workspace.id, {
        name: 'designer',
        startsWith: 'nothing',
        except: [],
      }),
    ).rejects.toMatchObject({
      code: 'plugin_refused',
      message: 'There is already a role with this name. Choose another one.',
    });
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
    const designs = { id: project.id, name: 'Shared', role: 'editor' };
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

  it.each(['revoked', 'removed'] as const)(
    'stops a write of someone who is %s while it is checked',
    async (how) => {
      const { ids, workspace, project } = await fixture();
      const revision = async () =>
        (
          await db
            .select({ revision: workspaces.rulesRevision })
            .from(workspaces)
            .where(eq(workspaces.id, workspace.id))
        )[0]!.revision;
      const before = await revision();

      await (how === 'removed'
        ? createMembers(db, ids.owner).removeMember(workspace.id, ids.designer)
        : createSharing(db, {
            id: ids.owner,
            email: `${ids.owner}@example.test`,
          }).revoke(project.id, { userId: ids.designer }));

      // Requests that were checked before carry the revision from then.
      expect(await revision()).toBe(before + 1);
    },
  );

  it('opens the domains of a site to who only sets its address', async () => {
    const { ids, workspace, project } = await fixture();
    const id = await createRole(db, ids.owner, workspace.id, {
      name: 'Addresses',
      startsWith: 'nothing',
      except: ['workspace.setSiteAddress'],
    });
    await createSharing(db, {
      id: ids.owner,
      email: `${ids.owner}@example.test`,
    }).changeRole(project.id, ids.viewer, id);

    expect(
      await createDomains(db, ids.viewer).listDomains(project.id, project.id),
    ).toMatchObject({ hasAddress: false, isLive: false });
    await expect(
      createDomains(db, ids.editor).listDomains(project.id, project.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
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
      "role_id = 'other'",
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
