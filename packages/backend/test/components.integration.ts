import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  componentRevisions,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import {
  type Component,
  type ComponentsDocument,
  makeComponent,
  type PageDocument,
  type ProjectRole,
  placedGeometry,
} from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createComponents,
  createManagement,
  createPages,
  createProjects,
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

const users = ['owner', 'designer', 'editor', 'viewer', 'stranger'] as const;

type Users = Record<(typeof users)[number], string>;

/** A project with a web app and its Home page. */
async function project(ids: Users, name: string) {
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name,
  });
  const created = await createProjects(db, ids.owner).createProject(
    workspace.id,
    { name, description: '', start: 'website' },
  );
  const [app] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(eq(projectParts.applicationId, created.id));
  const [page] = await db
    .select({ id: projectPages.id })
    .from(projectPages)
    .where(eq(projectPages.applicationId, created.id));

  if (!app || !page) {
    throw new Error('A new project has an app and its Home page.');
  }

  return { id: created.id, app: app.id, page: page.id };
}

async function fixture() {
  const ids = Object.fromEntries(
    users.map((role) => [role, crypto.randomUUID()]),
  ) as Users;
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Components test',
    })),
  );
  const own = await project(ids, 'Blog');
  const other = await project(ids, 'Elsewhere');
  const roles: ProjectRole[] = ['designer', 'editor', 'viewer'];
  await db.insert(applicationGrants).values(
    roles.map((role) => ({
      applicationId: own.id,
      userId: ids[role],
      role,
    })),
  );
  const executionId = crypto.randomUUID();
  const as = Object.fromEntries(
    users.map((role) => [
      role,
      createComponents(
        db,
        ids[role],
        role === 'owner' ? executionId : undefined,
      ),
    ]),
  ) as Record<(typeof users)[number], ReturnType<typeof createComponents>>;

  return { ids, own, other, as, executionId };
}

/** The Home page with a card in it. */
function withCard(document: PageDocument): PageDocument {
  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: 'card',
        parentId: document.nodes[0]!.id,
        type: 'rectangle',
        text: '',
        layout: {
          direction: 'vertical',
          gap: 0,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
          align: 'stretch',
          justify: 'start',
          wrap: false,
        },
        ...placedGeometry({ x: 0, y: 0, width: 240, height: 120 }),
      },
    ],
  };
}

/** A card component made from a page of the app, and the page with a copy. */
function card(document: PageDocument, app: string) {
  const made = makeComponent(withCard(document), 'card', {
    id: crypto.randomUUID(),
    name: 'Card',
    partId: app,
  });

  if (!made) {
    throw new Error('The card can become a component.');
  }

  return made;
}

function components(...items: Component[]): ComponentsDocument {
  return { version: 1, components: items };
}

describe('project components', () => {
  it('start empty, and save in revisions that members can read', async () => {
    const { own, as, ids, executionId } = await fixture();
    const home = await createPages(db, ids.owner).getPage(
      own.id,
      own.app,
      own.page,
    );
    const { component } = card(home.document, own.app);

    expect(await as.owner.getComponents(own.id)).toMatchObject({
      revision: 0,
      components: { version: 1, components: [] },
    });
    expect(
      await as.owner.saveComponents(own.id, 0, components(component)),
    ).toMatchObject({ revision: 1 });
    expect(await as.viewer.getComponents(own.id)).toMatchObject({
      revision: 1,
      components: { components: [{ id: component.id, name: 'Card' }] },
    });
    await expect(as.stranger.getComponents(own.id)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(
      await db
        .select({ executionId: auditEvents.executionId })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, own.id),
            eq(auditEvents.operation, 'project_components.saved'),
          ),
        ),
    ).toEqual([{ executionId }]);
  });

  it('let owners and designers save, and no one else', async () => {
    const { own, as } = await fixture();

    expect(
      await as.designer.saveComponents(own.id, 0, components()),
    ).toMatchObject({ revision: 1 });

    for (const role of ['editor', 'viewer', 'stranger'] as const) {
      await expect(
        as[role].saveComponents(own.id, 1, components()),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }
  });

  it('refuse a save over a revision saved since', async () => {
    const { own, as } = await fixture();
    await as.owner.saveComponents(own.id, 0, components());

    await expect(
      as.designer.saveComponents(own.id, 0, components()),
    ).rejects.toMatchObject({ code: 'components_conflict' });
  });

  it('keep only the project’s own apps in scopes', async () => {
    const { own, other, as, ids } = await fixture();
    const home = await createPages(db, ids.owner).getPage(
      own.id,
      own.app,
      own.page,
    );
    const { component } = card(home.document, own.app);
    const saved = await as.owner.saveComponents(
      own.id,
      0,
      components({ ...component, scope: { apps: [own.app, other.app] } }),
    );

    expect(saved.components.components[0]?.scope.apps).toEqual([own.app]);
  });

  it('let a page place copies of its app’s components', async () => {
    const { own, as, ids } = await fixture();
    const pages = createPages(db, ids.owner);
    const home = await pages.getPage(own.id, own.app, own.page);
    const made = card(home.document, own.app);
    await as.owner.saveComponents(own.id, 0, components(made.component));
    const saved = await pages.savePage(
      own.id,
      own.app,
      own.page,
      home.revision,
      { name: home.name, document: made.page },
    );

    expect(saved.document.nodes.at(-1)).toMatchObject({
      type: 'component',
      component: made.component.id,
    });
  });

  it('refuse copies of another project’s components', async () => {
    const { own, other, as, ids } = await fixture();
    const pages = createPages(db, ids.owner);
    const otherHome = await pages.getPage(other.id, other.app, other.page);
    const foreign = card(otherHome.document, other.app);
    await as.owner.saveComponents(other.id, 0, components(foreign.component));
    const home = await pages.getPage(own.id, own.app, own.page);
    const placed: PageDocument = {
      ...home.document,
      nodes: [
        ...home.document.nodes,
        { ...foreign.page.nodes.at(-1)!, parentId: home.document.nodes[0]!.id },
      ],
    };

    await expect(
      pages.savePage(own.id, own.app, own.page, home.revision, {
        name: home.name,
        document: placed,
      }),
    ).rejects.toMatchObject({ code: 'component_unavailable' });
  });

  it('refuse copies filled from variables the project does not have', async () => {
    const { own, as, ids } = await fixture();
    const pages = createPages(db, ids.owner);
    const home = await pages.getPage(own.id, own.app, own.page);
    const made = card(home.document, own.app);
    await as.owner.saveComponents(own.id, 0, components(made.component));
    const filled: PageDocument = {
      ...made.page,
      nodes: made.page.nodes.map((node) =>
        node.type === 'component'
          ? { ...node, fill: { variable: crypto.randomUUID(), props: {} } }
          : node,
      ),
    };

    await expect(
      pages.savePage(own.id, own.app, own.page, home.revision, {
        name: home.name,
        document: filled,
      }),
    ).rejects.toMatchObject({ code: 'invalid_page_link' });
    // A main design holding the filled copy is refused the same way.
    await expect(
      as.owner.saveComponents(
        own.id,
        1,
        components(made.component, {
          ...made.component,
          id: crypto.randomUUID(),
          name: 'Section',
          design: filled,
        }),
      ),
    ).rejects.toMatchObject({ code: 'invalid_page_link' });
  });

  it('refuse copies of components of an app the page is not in', async () => {
    const { own, as, ids } = await fixture();
    const pages = createPages(db, ids.owner);
    const mobile = await createProjects(db, ids.owner).addPart(own.id, {
      kind: 'mobile',
    });
    const home = await pages.getPage(own.id, own.app, own.page);
    const made = card(home.document, own.app);
    await as.owner.saveComponents(own.id, 0, components(made.component));
    const [first] = await db
      .select({ id: projectPages.id })
      .from(projectPages)
      .where(eq(projectPages.partId, mobile.id));
    const screen = await pages.getPage(own.id, mobile.id, first!.id);
    const placed: PageDocument = {
      ...screen.document,
      nodes: [
        ...screen.document.nodes,
        { ...made.page.nodes.at(-1)!, parentId: screen.document.nodes[0]!.id },
      ],
    };

    await expect(
      pages.savePage(own.id, mobile.id, screen.id, screen.revision, {
        name: screen.name,
        document: placed,
      }),
    ).rejects.toMatchObject({ code: 'component_unavailable' });

    // Added to the mobile app, the component can be placed there.
    await as.owner.saveComponents(
      own.id,
      1,
      components({
        ...made.component,
        scope: { apps: [own.app, mobile.id] },
      }),
    );
    expect(
      await pages.savePage(own.id, mobile.id, screen.id, screen.revision, {
        name: screen.name,
        document: placed,
      }),
    ).toMatchObject({ revision: screen.revision + 1 });
  });
  it('keep one revision for a run of autosaves', async () => {
    const { own, as, ids } = await fixture();
    const home = await createPages(db, ids.owner).getPage(
      own.id,
      own.app,
      own.page,
    );
    const { component } = card(home.document, own.app);
    await as.owner.saveComponents(own.id, 0, components(component));
    await as.owner.saveComponents(own.id, 1, components(component), true);
    await as.owner.saveComponents(
      own.id,
      2,
      components({ ...component, name: 'Renamed' }),
      true,
    );
    // Someone else's autosave starts a run of its own.
    await as.designer.saveComponents(own.id, 3, components(component), true);

    expect(
      (
        await db
          .select({ revision: componentRevisions.revision })
          .from(componentRevisions)
          .where(eq(componentRevisions.applicationId, own.id))
      ).map((row) => row.revision),
    ).toEqual([1, 3, 4]);
    expect(
      await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, own.id),
            eq(auditEvents.operation, 'project_components.autosaved'),
          ),
        ),
    ).toHaveLength(2);
  });

  it('refuse a component offered in none of the project’s apps', async () => {
    const { own, other, as, ids } = await fixture();
    const home = await createPages(db, ids.owner).getPage(
      own.id,
      own.app,
      own.page,
    );
    const { component } = card(home.document, own.app);

    await expect(
      as.owner.saveComponents(
        own.id,
        0,
        components({ ...component, scope: { apps: [other.app] } }),
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('keep copies placed before their app left the scope, but refuse new ones', async () => {
    const { own, as, ids } = await fixture();
    const pages = createPages(db, ids.owner);
    const mobile = await createProjects(db, ids.owner).addPart(own.id, {
      kind: 'mobile',
    });
    const home = await pages.getPage(own.id, own.app, own.page);
    const made = card(home.document, own.app);
    await as.owner.saveComponents(own.id, 0, components(made.component));
    const placed = await pages.savePage(
      own.id,
      own.app,
      own.page,
      home.revision,
      { name: home.name, document: made.page },
    );
    // The component moves to the mobile app only.
    await as.owner.saveComponents(
      own.id,
      1,
      components({ ...made.component, scope: { apps: [mobile.id] } }),
    );
    const copy = placed.document.nodes.at(-1)!;

    // The page still saves with the copy it had.
    const kept = await pages.savePage(
      own.id,
      own.app,
      own.page,
      placed.revision,
      { name: home.name, document: placed.document },
    );
    expect(kept.revision).toBe(placed.revision + 1);

    // A second copy is new, so the app's page cannot add it.
    await expect(
      pages.savePage(own.id, own.app, own.page, kept.revision, {
        name: home.name,
        document: {
          ...kept.document,
          nodes: [...kept.document.nodes, { ...copy, id: 'second-copy' }],
        },
      }),
    ).rejects.toMatchObject({ code: 'component_unavailable' });
  });
});
