import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  projectParts,
  user,
} from '@texivora/database/schema';
import type { PageDocument, PageNode } from '@texivora/kernel';
import { eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createAppDrafts,
  createAppEdits,
  createHiddenPages,
  createManagement,
  createPages,
  createProjects,
  createRoles,
} from './helpers';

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
  const { id: roleId } = await createRoles(db, owner).createRole(workspaceId, {
    name: 'Client',
    startsWith: 'everything',
    rules: [],
  });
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
    hide: (pageId: string, roles: string[]) =>
      createHiddenPages(db, owner).hidePage(projectId, pageId, roles),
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

describe('hidden pages', () => {
  it('leaves a page out for the role it is hidden from, and for no other', async () => {
    const { owner, designer, client, roleId, projectId, partId, ...ids } =
      await fixture();
    await ids.hide(ids.pricesId, [roleId]);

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

    // An app opens at the first page that someone sees, which is Home.
    await expect(ids.hide(ids.homeId, [roleId])).rejects.toMatchObject({
      code: 'access_denied',
    });
    await createPages(db, owner).deletePage(projectId, partId, ids.homeId, 1);
    expect(await firstPage(designer)).toBe(ids.pricesId);
    expect(await firstPage(client)).toBeNull();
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
    await ids.hide(ids.pricesId, [roleId]);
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
    await drafts.changePage(projectId, draftId, ids.homeId, { name: 'Start' });
    await ids.hide(pricesId, [roleId]);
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

  it('lets only the owner hide pages, and only from roles of the workspace', async () => {
    const { owner, designer, workspaceId, projectId, pricesId, ...ids } =
      await fixture();
    const other = await fixture();

    await expect(
      createHiddenPages(db, designer).hidePage(projectId, pricesId, []),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      createHiddenPages(db, designer).listHidden(projectId),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(ids.hide(other.pricesId, ['designer'])).rejects.toMatchObject({
      code: 'access_denied',
    });
    await expect(ids.hide(pricesId, [other.roleId])).rejects.toMatchObject({
      code: 'access_denied',
    });

    // A deleted role leaves nothing behind.
    await db
      .delete(applicationGrants)
      .where(eq(applicationGrants.roleId, ids.roleId));
    await ids.hide(pricesId, ['viewer', ids.roleId]);
    await createRoles(db, owner).deleteRole(workspaceId, ids.roleId);
    expect(await createHiddenPages(db, owner).listHidden(projectId)).toEqual([
      { pageId: pricesId, role: 'viewer' },
    ]);
  });
});
