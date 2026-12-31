import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  closedDraftChanges,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import {
  createPageDocument,
  type PageDocument,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { server as permissionsServer } from '@texivora/permissions-plugin/server';
import { roles } from '@texivora/permissions-plugin/tables';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createActivity,
  createActivityEntries,
  createActivityRecovery,
  createAppDrafts,
  createAppEdits,
  createComponents,
  createManagement,
  createPages,
  createPluginServers,
  createProjects,
  createThemes,
  createVariables,
} from './helpers';

const box = placedGeometry({ x: 0, y: 0, width: 240, height: 120 });
const agentId = 'https://claude.ai/oauth/claude-code-client-metadata';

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

/** What the Permissions plugin does for someone, about hiding. */
function createHiding(actorId: string) {
  const servers = createPluginServers(db, actorId);
  const action = 'workspace.viewProject';

  function run(projectId: string, name: string, input?: unknown) {
    return servers.run(projectId, permissionsServer.id, {
      kind: name === 'rules' ? 'query' : 'action',
      name,
      ...(input !== undefined && { input }),
    });
  }

  return {
    hide: (projectId: string, target: string[], role: string) =>
      run(projectId, 'saveRule', { role, action, target, parts: [] }),
    show: (projectId: string, target: string[], role: string) =>
      run(projectId, 'deleteRule', { role, action, target }),
    list: (projectId: string) => run(projectId, 'rules'),
    runForWorkspace: (workspaceId: string, name: string, input: unknown) =>
      servers.runForWorkspace(workspaceId, permissionsServer.id, {
        kind: 'action',
        name,
        input,
      }),
  };
}

/** A site with the pages Home and Prices, shared with two designers. */
async function fixture() {
  const [owner, designer, client] = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ];
  await db.insert(user).values(
    [owner, designer, client].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Hidden pages test',
    })),
  );
  const { id: workspaceId } = await createManagement(db, owner).saveWorkspace({
    name: 'Hidden pages',
  });
  await createHiding(owner).runForWorkspace(workspaceId, 'saveRole', {
    name: 'Client',
    startsWith: 'everything',
    except: [],
  });
  const [role] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.workspaceId, workspaceId));
  const roleId = role!.id;
  const { id: projectId } = await createProjects(db, owner).createProject(
    workspaceId,
    { name: 'Site', description: '', start: 'website' },
  );
  await db.insert(applicationGrants).values([
    { applicationId: projectId, userId: designer, role: 'designer' },
    { applicationId: projectId, userId: client, role: 'viewer', roleId },
  ]);
  const [app] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(eq(projectParts.applicationId, projectId));
  const partId = app!.id;
  const pages = createPages(db, owner);
  const [home] = await pages.listPages(projectId, partId);
  const prices = await pages.createPage(projectId, partId, 'Prices');
  // Pages are listed in the order they were made, also within a second.
  await db
    .update(projectPages)
    .set({ createdAt: new Date(Date.now() - 60_000) })
    .where(eq(projectPages.id, home!.id));

  return {
    owner,
    designer,
    client,
    workspaceId,
    roleId,
    projectId,
    partId,
    homeId: home!.id,
    pricesId: prices.id,
    hide: (pageId: string, role = roleId) =>
      createHiding(owner).hide(projectId, [pageId], role),
    show: (pageId: string) =>
      createHiding(owner).show(projectId, [pageId], roleId),
  };
}

/** The page with a button that leads to another one. */
function linkingTo(document: PageDocument, pageId: string): PageDocument {
  const [root, ...nodes] = document.nodes;

  return {
    ...document,
    nodes: [
      { ...root, action: { type: 'navigate', pageId } } as PageNode,
      ...nodes,
    ],
  };
}

/** A page with a section that holds a title and a secret, for its owner. */
async function pageWithSecret() {
  const made = await fixture();
  const { owner, projectId, partId, homeId, roleId } = made;
  const own = createPages(db, owner);
  const { document } = await own.getPage(projectId, partId, homeId);
  const [root] = document.nodes;
  const section = {
    ...root,
    id: 'section',
    parentId: root!.id,
    ...box,
  } as PageNode;
  const text = (id: string): PageNode => ({
    id,
    parentId: 'section',
    type: 'text',
    variant: 'paragraph',
    text: `The ${id}`,
    ...box,
  });
  await own.savePage(projectId, partId, homeId, 1, {
    name: 'Home',
    document: {
      ...document,
      nodes: [root!, section, text('secret'), text('title')],
    },
  });

  return {
    ...made,
    own,
    hideSecret: () =>
      createHiding(owner).hide(projectId, [homeId, 'secret'], roleId),
  };
}

function ids({ nodes }: PageDocument) {
  return nodes.slice(1).map(({ id }) => id);
}

describe('hidden elements', () => {
  it('leaves one out for a role, and keeps it when they save', async () => {
    const { client, designer, projectId, partId, homeId, own, hideSecret } =
      await pageWithSecret();
    await hideSecret();
    const pages = createPages(db, client);
    const { document } = await pages.getPage(projectId, partId, homeId);
    const other = await createPages(db, designer).getPage(
      projectId,
      partId,
      homeId,
    );

    expect(ids(document)).toEqual(['section', 'title']);
    expect(ids(other.document)).toEqual(['section', 'secret', 'title']);

    const saved = await pages.savePage(projectId, partId, homeId, 2, {
      name: 'Home',
      document: {
        ...document,
        nodes: document.nodes.map((node) =>
          node.id === 'title' ? ({ ...node, text: 'New' } as PageNode) : node,
        ),
      },
    });
    expect(ids(saved.document)).toEqual(['section', 'title']);
    const whole = await own.getPage(projectId, partId, homeId);
    expect(ids(whole.document)).toEqual(['section', 'secret', 'title']);
    expect(whole.document.nodes.at(-1)).toMatchObject({ text: 'New' });

    // Without what holds it, there is no place left for it.
    await expect(
      pages.savePage(projectId, partId, homeId, 3, {
        name: 'Home',
        document: { ...document, nodes: document.nodes.slice(0, 1) },
      }),
    ).rejects.toMatchObject({ code: 'hidden_content' });
  });

  it('refuses a page that was opened before one was shown again', async () => {
    const { owner, client, projectId, partId, homeId, roleId, hideSecret } =
      await pageWithSecret();
    await hideSecret();
    const pages = createPages(db, client);
    const { document, hiddenVersion } = await pages.getPage(
      projectId,
      partId,
      homeId,
    );
    const save = (version: string) =>
      pages.savePage(projectId, partId, homeId, 2, {
        name: 'Start',
        document,
        hiddenVersion: version,
      });
    await createHiding(owner).show(projectId, [homeId, 'secret'], roleId);

    await expect(save(hiddenVersion)).rejects.toMatchObject({
      code: 'revision_conflict',
    });
    await hideSecret();
    await expect(save(hiddenVersion)).resolves.toMatchObject({ revision: 3 });
  });

  it('does not name one that is locked too', async () => {
    const { owner, client, projectId, partId, homeId, hideSecret } =
      await pageWithSecret();
    await createPluginServers(db, owner).run(projectId, permissionsServer.id, {
      kind: 'action',
      name: 'saveRule',
      input: {
        role: null,
        action: 'editor.editPages',
        target: [homeId, 'secret'],
        parts: ['text'],
      },
    });
    await hideSecret();

    await expect(
      createPages(db, client).deletePage(projectId, partId, homeId, 2),
    ).rejects.toMatchObject({
      code: 'element_limited',
      message: expect.stringContaining('something you can’t see'),
    });
  });

  it('hides it from the agents of those people, and keeps it in drafts', async () => {
    const { client, projectId, partId, homeId, own, hideSecret } =
      await pageWithSecret();
    const agent = createAppDrafts(db, client, agentId);
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    const change = (text: string) =>
      agent.changePage(projectId, draftId, homeId, {
        edits: [{ do: 'change', id: 'title', set: { text } }],
      });
    // Also when it is hidden only after the draft has it.
    await change('First');
    await hideSecret();

    expect(ids((await change('Second')).document)).toEqual([
      'section',
      'title',
    ]);
    expect(
      ids((await agent.readPage(projectId, draftId, homeId)).document),
    ).toEqual(['section', 'title']);
    await expect(
      agent.changePage(projectId, draftId, homeId, {
        edits: [{ do: 'remove', id: 'section' }],
      }),
    ).rejects.toMatchObject({ code: 'hidden_content' });

    const person = createAppEdits(db, client);
    const review = await person.reviewEdits(projectId, draftId);
    const before = await person.previewSaved(projectId, draftId);
    expect(JSON.stringify([review, before])).not.toContain('The secret');
    expect(JSON.stringify([review, before])).toContain('The title');
    await person.acceptEdits(projectId, draftId, review.version, [homeId]);
    const { document } = await own.getPage(projectId, partId, homeId);
    expect(ids(document)).toEqual(['section', 'secret', 'title']);
    expect(document.nodes.at(-1)).toMatchObject({ text: 'Second' });
  });

  it('does not let a draft undo what they cannot see', async () => {
    const { client, projectId, partId, homeId, own, hideSecret } =
      await pageWithSecret();
    await hideSecret();
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    await createAppDrafts(db, client, agentId).changePage(
      projectId,
      draftId,
      homeId,
      { name: 'Start' },
    );
    const { document } = await own.getPage(projectId, partId, homeId);
    await own.savePage(projectId, partId, homeId, 2, {
      name: 'Home',
      document: {
        ...document,
        nodes: document.nodes.map((node) =>
          node.id === 'secret' ? ({ ...node, text: 'New' } as PageNode) : node,
        ),
      },
    });
    const person = createAppEdits(db, client);
    const { version } = await person.reviewEdits(projectId, draftId);

    await expect(
      person.acceptEdits(projectId, draftId, version, [homeId]),
    ).rejects.toMatchObject({ code: 'page_edit_failed' });
  });
});

describe('hidden pages', () => {
  it('leaves a page out for the role it is hidden from, and for no other', async () => {
    const { owner, designer, client, roleId, projectId, partId, ...ids } =
      await fixture();
    await ids.hide(ids.pricesId);

    async function names(actorId: string) {
      const pages = await createPages(db, actorId).listPages(projectId, partId);

      return pages.map(({ name }) => name).sort();
    }

    expect(await names(owner)).toEqual(['Home', 'Prices']);
    expect(await names(designer)).toEqual(['Home', 'Prices']);
    expect(await names(client)).toEqual(['Home']);
    const pages = createPages(db, client);
    expect(
      (await pages.listLinkTargets(projectId)).map(({ name }) => name),
    ).toEqual(['Home']);
    await expect(
      pages.getPage(projectId, partId, ids.pricesId),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      pages.deletePage(projectId, partId, ids.pricesId, 1),
    ).rejects.toMatchObject({ code: 'access_denied' });

    async function firstPage(actorId: string) {
      const [project] = await createManagement(db, actorId).listApplications();

      return project?.parts[0]?.firstPageId;
    }

    // An app opens at the first page that someone sees.
    expect(await firstPage(client)).toBe(ids.homeId);
    await ids.show(ids.pricesId);
    await ids.hide(ids.homeId);
    expect(await firstPage(designer)).toBe(ids.homeId);
    expect(await firstPage(client)).toBe(ids.pricesId);
  });

  it('keeps a link to a page that whoever saves cannot see', async () => {
    const { owner, client, roleId, projectId, partId, homeId, ...ids } =
      await fixture();
    const own = createPages(db, owner);
    const home = await own.getPage(projectId, partId, homeId);
    await own.savePage(projectId, partId, homeId, 1, {
      name: 'Home',
      document: linkingTo(home.document, ids.pricesId),
    });
    await ids.hide(ids.pricesId);
    const pages = createPages(db, client);
    const { document } = await pages.getPage(projectId, partId, homeId);

    await expect(
      pages.savePage(projectId, partId, homeId, 2, { name: 'Start', document }),
    ).resolves.toMatchObject({ name: 'Start', revision: 3 });
  });

  it('hides it from the agents of those people, with what they drafted of it', async () => {
    const { client, roleId, projectId, partId, pricesId, ...ids } =
      await fixture();
    const drafts = createAppDrafts(db, client, agentId);
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    await drafts.changePage(projectId, draftId, pricesId, { name: 'Costs' });
    await drafts.changePage(projectId, draftId, ids.homeId, {
      name: 'Start',
      edits: [
        {
          do: 'change',
          id: 'root',
          set: { action: { type: 'navigate', pageId: pricesId } },
        },
      ],
    });
    await ids.hide(pricesId);
    await expect(
      drafts.readPage(projectId, draftId, pricesId),
    ).rejects.toMatchObject({ code: 'app_draft_failed' });
    await expect(
      drafts.changePage(projectId, draftId, pricesId, { name: 'Fees' }),
    ).rejects.toMatchObject({ code: 'app_draft_failed' });
    const [listed] = await drafts.listDrafts(projectId);
    expect(listed!.pages.map(({ name }) => name)).toEqual(['Start']);
    const person = createAppEdits(db, client);
    const review = await person.reviewEdits(projectId, draftId);
    const before = await person.previewSaved(projectId, draftId);

    expect(review.pages.map(({ name }) => name)).toEqual(['Start']);
    expect(before.pages.map(({ id }) => id)).toEqual([ids.homeId]);
    expect(
      [...review.files, ...before.files].filter(({ path }) =>
        path.includes('prices'),
      ),
    ).toEqual([]);
    // Nor does a link to it say what its address is.
    expect(JSON.stringify([review, before])).not.toMatch(/prices|costs/i);
    await person.acceptEdits(projectId, draftId, review.version, [ids.homeId]);
    const pages = createPages(db, ids.owner);
    expect(
      (await pages.listPages(projectId, partId)).map(({ name }) => name).sort(),
    ).toEqual(['Prices', 'Start']);

    const next = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    await expect(
      drafts.changePage(projectId, next.draftId, pricesId, { name: 'Costs' }),
    ).rejects.toMatchObject({ code: 'app_draft_failed' });
  });

  it('changes nothing about the rest of an app when its home page is hidden', async () => {
    const { client, projectId, partId, homeId, pricesId, hide } =
      await fixture();
    const agent = createAppDrafts(db, client, agentId);
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    await agent.changePage(projectId, draftId, homeId, { name: 'Start' });
    await hide(homeId);
    await agent.changePage(projectId, draftId, pricesId, { name: 'Costs' });

    const [draft] = await agent.listDrafts(projectId);
    expect(draft?.pages.map(({ name }) => name)).toEqual(['Costs']);

    const pages = createPages(db, client);
    expect(await pages.listPages(projectId, partId)).toMatchObject([
      { id: pricesId, isHome: false },
    ]);
    const { document } = await pages.createPage(
      projectId,
      partId,
      'Not found',
      'notFound',
    );
    expect(JSON.stringify(document)).toContain(homeId);
    expect(JSON.stringify(document)).not.toContain(pricesId);
  });

  it('shows a changed component without what a hidden page gives it', async () => {
    const { owner, client, roleId, projectId, partId, pricesId, ...ids } =
      await fixture();
    const own = createPages(db, owner);
    const design = createPageDocument();
    const label: PageNode = {
      id: 'label',
      parentId: 'root',
      type: 'text',
      variant: 'paragraph',
      text: '',
      links: { text: [{ prop: 'label' }] },
      ...box,
    };
    const card = {
      id: crypto.randomUUID(),
      name: 'Card',
      scope: { apps: [partId] },
      design: { ...design, nodes: [...design.nodes, label] },
      props: [
        {
          id: 'label',
          name: 'Label',
          kind: 'text',
          default: '',
          sample: 'The sample',
        },
      ],
    };
    await createComponents(db, owner).saveComponents(projectId, 0, {
      version: 1,
      components: [card],
    });
    const { document } = await own.getPage(projectId, partId, pricesId);
    await own.savePage(projectId, partId, pricesId, 1, {
      name: 'Prices',
      document: {
        ...document,
        nodes: [
          ...document.nodes,
          {
            id: 'copy',
            parentId: 'root',
            type: 'component',
            component: card.id,
            props: { label: 'The secret' },
            ...box,
          },
        ],
      },
    });
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      partId,
    );
    await createAppDrafts(db, client, agentId).changeComponent(
      projectId,
      draftId,
      card.id,
      { edits: [{ do: 'change', id: 'label', set: { variant: 'heading' } }] },
    );

    async function shown() {
      const person = createAppEdits(db, client);

      return [
        await person.reviewEdits(projectId, draftId),
        await person.previewSaved(projectId, draftId),
      ].map((site) => JSON.stringify(site));
    }

    for (const site of await shown()) {
      expect(site).toContain('The secret');
    }

    await ids.hide(pricesId);

    for (const site of await shown()) {
      expect(site).not.toContain('The secret');
      expect(site).toContain('The sample');
    }
  });

  it('lets only the owner hide pages, and only from roles of the workspace', async () => {
    const { owner, designer, workspaceId, projectId, pricesId, ...ids } =
      await fixture();
    const other = await fixture();
    const theirs = createHiding(designer);

    for (const change of [theirs.hide, theirs.show]) {
      await expect(
        change(projectId, [pricesId], ids.roleId),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }

    await expect(theirs.list(projectId)).rejects.toMatchObject({
      code: 'access_denied',
    });
    await expect(ids.hide(pricesId, other.roleId)).rejects.toMatchObject({
      code: 'plugin_refused',
    });

    // Nor does Studio tell someone that anything is hidden from them.
    await ids.hide(pricesId, 'designer');
    expect(await createManagement(db, designer).listLimits(projectId)).toEqual(
      [],
    );

    // A deleted role leaves nothing behind.
    await db
      .delete(applicationGrants)
      .where(eq(applicationGrants.roleId, ids.roleId));
    await ids.hide(pricesId);
    await createHiding(owner).runForWorkspace(workspaceId, 'deleteRole', {
      id: ids.roleId,
    });
    expect(await createHiding(owner).list(projectId)).toEqual([
      {
        role: 'designer',
        action: 'workspace.viewProject',
        target: [pricesId],
        parts: [],
      },
    ]);
  });
});

describe('activity', () => {
  it('names nothing that someone can’t see, and what each person did', async () => {
    const { owner, designer, client, projectId, partId, ...ids } =
      await fixture();
    const agent = createAppDrafts(db, client, agentId);
    const start = () =>
      createAppEdits(db, client, agentId).startEdits(projectId, partId);
    const rename = (draftId: string, pageId: string, name: string) =>
      agent.changePage(projectId, draftId, pageId, { name });

    // One is accepted with two pages, and another one is discarded.
    const accepted = await start();
    await rename(accepted.draftId, ids.homeId, 'Start');
    await rename(accepted.draftId, ids.pricesId, 'Costs');
    const edits = createAppEdits(db, client);
    const review = await edits.reviewEdits(projectId, accepted.draftId);
    await edits.acceptEdits(projectId, accepted.draftId, review.version, [
      ids.homeId,
      ids.pricesId,
    ]);
    const discarded = await start();
    await rename(discarded.draftId, ids.homeId, 'Never');
    await createAppDrafts(db, client).discardDraft(
      projectId,
      discarded.draftId,
    );
    await createPages(db, designer).createPage(projectId, partId, 'About');
    await ids.hide(ids.pricesId);

    const read = async (actorId: string) =>
      (await createActivity(db, actorId).list(projectId)).entries;
    const drafts = (entries: Awaited<ReturnType<typeof read>>) =>
      entries.flatMap((entry) =>
        entry.kind === 'draft'
          ? [
              {
                outcome: entry.outcome,
                names: entry.changes.map((c) => c.name),
              },
            ]
          : [],
      );
    const all = await read(owner);

    // Nobody but the person a draft was for knows that they discarded it.
    expect(drafts(all)).toEqual([
      { outcome: 'accepted', names: ['Start', 'Costs'] },
    ]);
    // What the draft saved is not there a second time.
    expect(
      all
        .flatMap((entry) => (entry.kind === 'page' ? [entry.name] : []))
        .sort(),
    ).toEqual(['About', 'Prices']);
    expect(all.find(({ kind }) => kind === 'draft')).toMatchObject({
      agent: 'Claude Code',
      person: 'Hidden pages test',
      byAgent: false,
      name: expect.any(String),
    });

    const seen = await read(client);
    expect(drafts(seen)).toEqual([
      { outcome: 'discarded', names: ['Never'] },
      { outcome: 'accepted', names: ['Start'] },
    ]);
    expect(JSON.stringify(seen)).not.toMatch(/prices|costs/i);
  });

  it('goes on where the last part ended, and is not for viewers or strangers', async () => {
    const { owner, workspaceId, projectId } = await fixture();
    const [viewer, stranger] = [crypto.randomUUID(), crypto.randomUUID()];
    await db.insert(user).values(
      [viewer, stranger].map((id) => ({
        id,
        email: `${id}@example.test`,
        name: 'Someone else',
      })),
    );
    await db
      .insert(applicationGrants)
      .values({ applicationId: projectId, userId: viewer, role: 'viewer' });
    // Many in the same moment, as an app with many pages has.
    const at = new Date();

    for (let part = 0; part < 6; part += 1) {
      await db.insert(auditEvents).values(
        Array.from({ length: 11 }, () => ({
          id: crypto.randomUUID(),
          actorId: owner,
          workspaceId,
          applicationId: projectId,
          operation: 'item.saved',
          executionId: crypto.randomUUID(),
          createdAt: at,
        })),
      );
    }

    const activity = createActivity(db, owner);
    const first = await activity.list(projectId);
    const second = await activity.list(projectId, first.next!);
    const keys = [...first.entries, ...second.entries].map(({ key }) => key);
    expect(first.entries).toHaveLength(50);
    expect(second.next).toBeNull();
    expect(new Set(keys).size).toBe(keys.length);
    expect(
      [...first.entries, ...second.entries].filter(
        (entry) => entry.kind === 'event' && entry.event === 'item.saved',
      ),
    ).toHaveLength(66);

    for (const someone of [viewer, stranger]) {
      await expect(
        createActivity(db, someone).list(projectId),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }
  });

  it('shows each entry before and after, without what someone can’t see', async () => {
    const { owner, designer, client, projectId, ...ids } = await fixture();
    const agent = createAppDrafts(db, client, agentId);
    const { draftId } = await createAppEdits(db, client, agentId).startEdits(
      projectId,
      ids.partId,
    );
    await agent.changePage(projectId, draftId, ids.homeId, { name: 'Start' });
    await agent.changePage(projectId, draftId, ids.pricesId, {
      name: 'Costs',
      slug: 'what-it-costs',
    });
    const edits = createAppEdits(db, client);
    const { version } = await edits.reviewEdits(projectId, draftId);
    await edits.acceptEdits(projectId, draftId, version, [
      ids.homeId,
      ids.pricesId,
    ]);
    const { draftId: discardedId } = await createAppEdits(
      db,
      client,
      agentId,
    ).startEdits(projectId, ids.partId);
    await agent.changePage(projectId, discardedId, ids.homeId, {
      name: 'Never',
    });
    await createAppDrafts(db, client).discardDraft(projectId, discardedId);
    await ids.hide(ids.pricesId);

    const keysOf = async (actorId: string) =>
      (await createActivity(db, actorId).list(projectId)).entries.flatMap(
        (entry) => (entry.kind === 'draft' ? [entry.key] : []),
      );
    const [discarded, accepted] = await keysOf(client);
    const seen = createActivityEntries(db, client);
    const { changes } = await seen.open(projectId, accepted!);
    expect(changes).toMatchObject([
      {
        id: ids.homeId,
        name: 'Start',
        change: 'changed',
        details: [{ label: 'Name', after: 'Start' }],
      },
    ]);
    expect((await seen.open(projectId, discarded!)).changes).toMatchObject([
      { id: ids.homeId, details: [{ before: 'Start', after: 'Never' }] },
    ]);

    for (const version of ['before', 'after'] as const) {
      const drawn = await seen.draw(projectId, accepted!, version);
      expect(drawn.pages.find(({ id }) => id === ids.homeId)?.file).toBe(
        'index.html',
      );
      expect(JSON.stringify([changes, drawn])).not.toMatch(/prices|costs/i);
    }

    // Everyone sees what was accepted, and nobody else what was discarded.
    const others = createActivityEntries(db, designer);
    expect((await others.open(projectId, accepted!)).changes).toMatchObject([
      { id: ids.homeId },
      {
        id: ids.pricesId,
        details: [
          { label: 'Name' },
          { label: 'Address', after: 'what-it-costs' },
        ],
      },
    ]);
    await expect(others.open(projectId, discarded!)).rejects.toMatchObject({
      code: 'access_denied',
    });
    await expect(
      others.draw(projectId, discarded!, 'after'),
    ).rejects.toMatchObject({ code: 'access_denied' });

    // A key of another project opens nothing here.
    const elsewhere = await fixture();
    await expect(
      createActivityEntries(db, elsewhere.owner).open(
        elsewhere.projectId,
        accepted!,
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      createActivityEntries(db, elsewhere.owner).open(projectId, accepted!),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(owner).not.toBe(elsewhere.owner);
  });

  it('keeps showing how something was once it changed again or is gone', async () => {
    const { owner, projectId, partId } = await fixture();
    const pages = createPages(db, owner);
    const { id: pageId } = await pages.createPage(projectId, partId, 'About');
    const first = await pages.getPage(projectId, partId, pageId);
    await pages.savePage(projectId, partId, pageId, first.revision, {
      name: 'About us',
      document: first.document,
    });
    await pages.deletePage(projectId, partId, pageId, first.revision + 1);

    const activity = createActivity(db, owner);
    const entry = (await activity.list(projectId)).entries.find(
      (item) => item.kind === 'page' && item.pageId === pageId,
    )!;
    const entries = createActivityEntries(db, owner);
    // Both revisions as one, from before it was there.
    const { changes } = await entries.open(projectId, entry.key, 1);
    expect(changes).toMatchObject([{ id: pageId, change: 'added' }]);
    const [before, after] = await Promise.all(
      (['before', 'after'] as const).map((version) =>
        entries.draw(projectId, entry.key, version, 1),
      ),
    );
    expect(before!.pages.map(({ id }) => id)).not.toContain(pageId);
    expect(after!.pages.find(({ id }) => id === pageId)?.file).toMatch(/about/);
  });

  it('draws an entry with what its pages used then', async () => {
    const { owner, projectId, partId, homeId } = await fixture();
    const pages = createPages(db, owner);
    const variables = createVariables(db, owner);
    const entries = createActivityEntries(db, owner);
    const newest = async () =>
      (await createActivity(db, owner).list(projectId)).entries[0]!.key;
    const { variables: start } = await variables.getVariables(projectId);
    const greeting = (value: string, scope: string[]) => ({
      ...start,
      variables: [
        {
          id: variableId,
          name: 'Greeting',
          source: { type: 'value', value },
          scope: { project: false, apps: [], pages: scope },
          loading: 'automatic',
        },
      ],
    });
    const variableId = crypto.randomUUID();
    await variables.saveVariables(projectId, 0, greeting('Hello', [homeId]));
    const { document } = await pages.getPage(projectId, partId, homeId);
    await pages.savePage(projectId, partId, homeId, 1, {
      name: 'Home',
      document: {
        ...document,
        nodes: [
          document.nodes[0]!,
          {
            id: 'greeting',
            parentId: document.nodes[0]!.id,
            type: 'text',
            variant: 'paragraph',
            text: '',
            ...box,
            links: { text: [{ variable: variableId, column: 'value' }] },
          } as PageNode,
        ],
      },
    });
    const shown = await newest();
    // The page can no longer use it, which is not how it was.
    await pages.savePage(projectId, partId, homeId, 2, {
      name: 'Home',
      document,
    });
    await variables.saveVariables(projectId, 1, greeting('Bye', []));
    expect(
      JSON.stringify(await entries.draw(projectId, shown, 'after')),
    ).toContain('Hello');

    // An address that a draft changed is the older one before that.
    const about = await pages.createPage(projectId, partId, 'About');
    const agent = createAppDrafts(db, owner, agentId);
    const edits = createAppEdits(db, owner);

    for (const slug of ['about', 'about-us']) {
      const { draftId } = await createAppEdits(db, owner, agentId).startEdits(
        projectId,
        partId,
      );
      await agent.changePage(projectId, draftId, about.id, { slug });
      const { version } = await edits.reviewEdits(projectId, draftId);
      await edits.acceptEdits(projectId, draftId, version, [about.id]);
    }

    const moved = await newest();
    const fileOf = async (version: 'before' | 'after') =>
      (await entries.draw(projectId, moved, version)).pages.find(
        ({ id }) => id === about.id,
      )?.file;
    expect([await fileOf('before'), await fileOf('after')]).toEqual([
      'about/index.html',
      'about-us/index.html',
    ]);

    // Two pages that swapped addresses each have their own again.
    const team = await pages.createPage(projectId, partId, 'Team');
    const swap = await createAppEdits(db, owner, agentId).startEdits(
      projectId,
      partId,
    );

    for (const [id, slug] of [
      [about.id, 'between'],
      [team.id, 'about-us'],
      [about.id, 'team'],
    ] as const) {
      await agent.changePage(projectId, swap.draftId, id, { slug });
    }

    const { version: swapped } = await edits.reviewEdits(
      projectId,
      swap.draftId,
    );
    await edits.acceptEdits(projectId, swap.draftId, swapped, [
      about.id,
      team.id,
    ]);
    const { pages: apart } = await entries.draw(
      projectId,
      await newest(),
      'before',
    );
    expect(apart).toEqual(
      expect.arrayContaining([
        { id: about.id, file: 'about-us/index.html' },
        { id: team.id, file: 'team/index.html' },
      ]),
    );

    // A new site that was discarded has pages only in its draft.
    const { draftId, homePageId } = await agent.startDraft(projectId, 'Shop');
    await createAppDrafts(db, owner).discardDraft(projectId, draftId);
    const proposed = await newest();
    expect(
      (await entries.draw(projectId, proposed, 'after')).pages,
    ).toContainEqual({ id: homePageId, file: 'index.html' });
    expect((await entries.draw(projectId, proposed, 'before')).files).toEqual(
      [],
    );
  });

  it('recovers what an entry had, only by who can change that', async () => {
    const { designer, client, projectId, partId, ...ids } = await fixture();
    const pages = createPages(db, designer);

    const save = async (
      pageId: string,
      name: string,
      document?: PageDocument,
    ) => {
      const page = await pages.getPage(projectId, partId, pageId);

      return pages.savePage(projectId, partId, pageId, page.revision, {
        name,
        document: document ?? page.document,
      });
    };

    const about = await pages.createPage(projectId, partId, 'About');
    await save(about.id, 'About us');
    await pages.deletePage(projectId, partId, about.id, 2);
    await save(ids.pricesId, 'Costs');
    const { entries } = await createActivity(db, designer).list(projectId);
    const keyOf = (name: string) =>
      entries.find((entry) => entry.kind === 'page' && entry.name === name)!
        .key;
    const recovery = createActivityRecovery(db, designer);
    const back = (key: string, id: string) => ({
      key,
      version: 'before' as const,
      ids: [id],
    });

    // One that was deleted since is there again, with its older name.
    expect(
      await recovery.recover(projectId, back(keyOf('About us'), about.id)),
    ).toEqual({
      results: [{ id: about.id, name: 'About', problem: null }],
      appIds: [partId],
      isThemed: false,
    });
    expect(await pages.getPage(projectId, partId, about.id)).toMatchObject({
      name: 'About',
      revision: 3,
    });
    // What was not there before it can't be, and nothing is deleted for that.
    await expect(
      recovery.recover(projectId, back(keyOf('About'), about.id)),
    ).rejects.toMatchObject({ code: 'access_denied' });

    // Someone who can't see a page can't change it this way either.
    await ids.hide(ids.pricesId);
    await expect(
      createActivityRecovery(db, client).recover(
        projectId,
        back(keyOf('Costs'), ids.pricesId),
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    const elsewhere = await fixture();
    await expect(
      createActivityRecovery(db, elsewhere.owner).recover(
        elsewhere.projectId,
        back(keyOf('Costs'), ids.pricesId),
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(await pages.getPage(projectId, partId, ids.pricesId)).toMatchObject({
      name: 'Costs',
    });
  });

  it('recovers a page from where it was deleted, or leaves it deleted', async () => {
    const { designer, projectId, partId, homeId } = await fixture();
    const pages = createPages(db, designer);
    const entries = createActivityEntries(db, designer);
    const recovery = createActivityRecovery(db, designer);
    const newest = async (event: string) =>
      (await createActivity(db, designer).list(projectId)).entries.find(
        (entry) => entry.kind === 'event' && entry.event === event,
      )!;
    const team = await pages.createPage(projectId, partId, 'Team');
    const about = await pages.createPage(projectId, partId, 'About');
    const { document } = await pages.getPage(projectId, partId, about.id);
    await pages.savePage(projectId, partId, about.id, 1, {
      name: 'About',
      document: {
        ...document,
        nodes: document.nodes.map((node) => ({
          ...node,
          action: { type: 'navigate', pageId: team.id },
        })),
      },
    });
    await pages.deletePage(projectId, partId, team.id, 1);
    const teamDeleted = await newest('page.deleted');
    await pages.deletePage(projectId, partId, about.id, 2);
    const aboutDeleted = await newest('page.deleted');
    const back = (key: string, id: string) =>
      recovery.recover(projectId, { key, version: 'before', ids: [id] });

    expect(aboutDeleted).toMatchObject({ page: { id: about.id } });
    expect(await entries.open(projectId, aboutDeleted.key)).toMatchObject({
      changes: [{ id: about.id, name: 'About', change: 'removed' }],
      recoverable: expect.arrayContaining(['page']),
    });

    // Its older version links to a page that is gone, so it stays deleted.
    const linked = (
      await createActivity(db, designer).list(projectId)
    ).entries.find((entry) => entry.kind === 'page' && entry.revision === 2)!;
    await back(aboutDeleted.key, about.id);
    const now = await pages.getPage(projectId, partId, about.id);
    await pages.savePage(projectId, partId, about.id, now.revision, {
      name: 'About us',
      document,
    });
    await pages.deletePage(projectId, partId, about.id, now.revision + 1);
    expect(
      await recovery.recover(projectId, {
        key: linked.key,
        version: 'after',
        ids: [about.id],
      }),
    ).toMatchObject({
      results: [{ id: about.id, problem: expect.any(String) }],
      appIds: [],
    });
    await expect(
      pages.getPage(projectId, partId, about.id),
    ).rejects.toMatchObject({ code: 'access_denied' });

    // What happened while a page was deleted still shows without it.
    const home = await pages.getPage(projectId, partId, homeId);
    await pages.savePage(projectId, partId, homeId, home.revision, {
      name: 'Start',
      document: home.document,
    });
    // Some of what is saved together says only the second.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await back(teamDeleted.key, team.id);
    const started = (
      await createActivity(db, designer).list(projectId)
    ).entries.find((entry) => entry.kind === 'page' && entry.name === 'Start')!;
    const { pages: shown } = await entries.draw(
      projectId,
      started.key,
      'after',
    );
    expect(shown.map(({ id }) => id)).toContain(homeId);
    expect(shown.map(({ id }) => id)).not.toContain(team.id);
  });

  it('recovers the other variables when the name of one is taken', async () => {
    const { designer, projectId } = await fixture();
    const variables = createVariables(db, designer);
    const named = (name: string) => ({
      id: crypto.randomUUID(),
      name,
      source: { type: 'value', value: name },
      scope: { project: true, apps: [], pages: [] },
      loading: 'automatic',
    });
    const [one, two, other] = [named('One'), named('Two'), named('One')];
    const { variables: start } = await variables.getVariables(projectId);
    const save = (revision: number, list: unknown[]) =>
      variables.saveVariables(projectId, revision, {
        ...start,
        variables: list,
      });
    await save(0, [one, two]);
    const key = (await createActivity(db, designer).list(projectId)).entries[0]!
      .key;
    await save(1, [other]);

    const { results } = await createActivityRecovery(db, designer).recover(
      projectId,
      { key, version: 'after', ids: [one!.id, two!.id] },
    );
    expect(results).toMatchObject([
      { name: 'One', problem: 'Two variables are called One. Rename one.' },
      { name: 'Two', problem: null },
    ]);
  });

  it('names pages and items only for those who can know of them', async () => {
    const { owner, workspaceId, projectId, partId, homeId } = await fixture();
    const themer = crypto.randomUUID();
    await db.insert(user).values({
      id: themer,
      email: `${themer}@example.test`,
      name: 'Someone else',
    });
    await createHiding(owner).runForWorkspace(workspaceId, 'saveRole', {
      name: 'Colors only',
      startsWith: 'nothing',
      except: ['theme.edit'],
    });
    const [role] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.name, 'Colors only'));
    await db.insert(applicationGrants).values({
      applicationId: projectId,
      userId: themer,
      role: 'viewer',
      roleId: role!.id,
    });
    const { draftId } = await createAppEdits(db, owner, agentId).startEdits(
      projectId,
      partId,
    );
    await createAppDrafts(db, owner, agentId).changePage(
      projectId,
      draftId,
      homeId,
      { name: 'Secret page' },
    );
    const edits = createAppEdits(db, owner);
    const { version } = await edits.reviewEdits(projectId, draftId);
    await edits.acceptEdits(projectId, draftId, version, [homeId]);
    // As accepting a draft that deletes an item keeps it.
    await db.insert(closedDraftChanges).values({
      closedId: sql`(SELECT id FROM closed_drafts WHERE application_id = ${projectId})`,
      kind: 'removal',
      resourceId: crypto.randomUUID(),
      name: 'Secret item',
      document: JSON.stringify({
        kind: 'item',
        name: 'Secret item',
        base: '1',
      }),
    });
    const theme = createThemes(db, owner);
    const saved = await theme.getTheme(projectId);
    await theme.saveTheme(projectId, saved.revision, saved.theme);
    const pages = createPages(db, owner);
    const gone = await pages.createPage(projectId, partId, 'Secret plan');
    await pages.deletePage(projectId, partId, gone.id, 1);

    const all = await createActivity(db, owner).list(projectId);
    const key = all.entries.find(({ kind }) => kind === 'draft')!.key;
    expect(JSON.stringify(all)).toMatch(/Secret page.*Secret item/);
    const seen = await createActivity(db, themer).list(projectId);
    expect(seen.entries.map(({ kind }) => kind)).toContain('theme');
    expect(JSON.stringify(seen)).not.toMatch(/secret|page:/i);
    expect(JSON.stringify(seen)).not.toContain(homeId);
    expect(seen.entries).toContainEqual(
      expect.objectContaining({ event: 'page.deleted', page: null }),
    );

    const entries = createActivityEntries(db, themer);
    await expect(entries.open(projectId, key)).rejects.toMatchObject({
      code: 'access_denied',
    });
    const themed = seen.entries.find(({ kind }) => kind === 'theme')!.key;
    expect(await entries.open(projectId, themed)).toMatchObject({
      isDrawn: false,
    });
    await expect(
      entries.draw(projectId, themed, 'after'),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });
});
