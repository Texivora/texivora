import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import type {
  ProjectRole,
  Variable,
  VariableSource,
  VariablesDocument,
} from '@texivora/kernel';
import { placedGeometry, stateConditionFromTree } from '@texivora/kernel';
import { parseQuery, type QueryCollection } from '@texivora/queries';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createCollections,
  createManagement,
  createPages,
  createProjects,
  createVariables,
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

type StoredQuery = Extract<VariableSource, { type: 'query' }>['query'];

/** A project with a web app, its Home page and a Backend holding Posts. */
async function project(ids: Users, name: string) {
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name,
  });
  const created = await createProjects(db, ids.owner).createProject(
    workspace.id,
    { name, description: '', start: 'web-app-with-backend' },
  );
  const parts = await db
    .select({ id: projectParts.id, kind: projectParts.kind })
    .from(projectParts)
    .where(eq(projectParts.applicationId, created.id));
  const app = parts.find((part) => part.kind !== 'backend');
  const backend = parts.find((part) => part.kind === 'backend');
  const [page] = await db
    .select({ id: projectPages.id })
    .from(projectPages)
    .where(eq(projectPages.applicationId, created.id));

  if (!app || !backend || !page) {
    throw new Error('A new project has an app, its Home page and a Backend.');
  }

  const posts = await createCollections(db, ids.owner).createCollection(
    created.id,
    backend.id,
    {
      name: 'Posts',
      fields: [{ id: crypto.randomUUID(), name: 'Title', type: 'text' }],
    },
  );
  const collection: QueryCollection = {
    id: posts.id,
    name: posts.name,
    slug: posts.slug,
    fields: posts.fields,
  };

  return {
    id: created.id,
    app: app.id,
    backend: backend.id,
    page: page.id,
    posts,
    collection,
  };
}

async function fixture() {
  const ids = Object.fromEntries(
    users.map((role) => [role, crypto.randomUUID()]),
  ) as Users;
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Variables test',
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
      createVariables(
        db,
        ids[role],
        role === 'owner' ? executionId : undefined,
      ),
    ]),
  ) as Record<(typeof users)[number], ReturnType<typeof createVariables>>;

  return { ids, own, other, as, executionId };
}

function tree(
  text: string,
  collection: QueryCollection,
): Record<string, StoredQuery> {
  const parsed = parseQuery(text, [collection]);

  if (!parsed.query) {
    throw new Error(parsed.problem.message);
  }

  return JSON.parse(JSON.stringify(parsed.query));
}

function variable(name: string, page: string, query: StoredQuery): Variable {
  return {
    id: crypto.randomUUID(),
    name,
    source: { type: 'query', query, inputs: {} },
    scope: { project: false, apps: [], pages: [page] },
    loading: 'automatic',
  };
}

function document(...variables: Variable[]): VariablesDocument {
  return { version: 1, variables };
}

describe('project variables', () => {
  it('allows scoped page links, denies foreign and out-of-scope links, and retains broken links as placeholders', async () => {
    const { own, other, as, ids } = await fixture();
    const local: Variable = {
      id: crypto.randomUUID(),
      name: 'local',
      source: { type: 'value', value: 'Hello' },
      loading: 'automatic',
      scope: { project: false, apps: [], pages: [own.page] },
    };
    const outside: Variable = {
      ...local,
      id: crypto.randomUUID(),
      name: 'outside',
      scope: { project: false, apps: [], pages: [] },
    };
    const foreign: Variable = {
      ...local,
      id: crypto.randomUUID(),
      scope: { project: true, apps: [], pages: [] },
    };
    await as.owner.saveVariables(own.id, 0, document(local, outside));
    await as.owner.saveVariables(other.id, 0, document(foreign));
    const pages = createPages(db, ids.owner);
    const initial = await pages.getPage(own.id, own.app, own.page);
    const linked = (id: string) => ({
      ...initial.document,
      nodes: [
        ...initial.document.nodes,
        {
          id: 'linked-text',
          parentId: 'root',
          type: 'text' as const,
          variant: 'paragraph' as const,
          text: 'Placeholder',
          ...placedGeometry({ x: 0, y: 0, width: 300, height: 60 }),
          links: { text: [{ variable: id, column: 'value' }] },
        },
      ],
    });

    await expect(
      pages.savePage(own.id, own.app, own.page, initial.revision, {
        name: initial.name,
        document: linked(foreign.id),
      }),
    ).rejects.toThrow();
    await expect(
      pages.savePage(own.id, own.app, own.page, initial.revision, {
        name: initial.name,
        document: linked(outside.id),
      }),
    ).rejects.toThrow();
    const saved = await pages.savePage(
      own.id,
      own.app,
      own.page,
      initial.revision,
      { name: initial.name, document: linked(local.id) },
    );
    expect(saved.document.nodes.at(-1)).toMatchObject({
      links: { text: [{ variable: local.id }] },
    });
    await as.owner.saveVariables(own.id, 1, document(outside));
    const preserved = await pages.savePage(
      own.id,
      own.app,
      own.page,
      saved.revision,
      { name: 'Still editable', document: saved.document },
    );
    expect(preserved.document.nodes.at(-1)).toMatchObject({
      text: 'Placeholder',
    });
  });
  it('accept state conditions on the page’s own variables, and refuse foreign ones and unknown columns', async () => {
    const { own, other, as, ids } = await fixture();
    const local: Variable = {
      id: crypto.randomUUID(),
      name: 'local',
      source: { type: 'value', value: 'Hello' },
      loading: 'automatic',
      scope: { project: false, apps: [], pages: [own.page] },
    };
    const foreign: Variable = {
      ...local,
      id: crypto.randomUUID(),
      scope: { project: true, apps: [], pages: [] },
    };
    await as.owner.saveVariables(own.id, 0, document(local));
    await as.owner.saveVariables(other.id, 0, document(foreign));
    const pages = createPages(db, ids.owner);
    const initial = await pages.getPage(own.id, own.app, own.page);

    const withState = (variable: string, column: string) => {
      const condition = stateConditionFromTree({
        type: 'binary',
        operator: '=',
        left: { type: 'column', source: variable, column },
        right: { type: 'value', value: 'Hello' },
      });

      if (!condition.success) {
        throw condition.error;
      }

      return {
        ...initial.document,
        nodes: initial.document.nodes.map((node) =>
          node.parentId === null
            ? {
                ...node,
                states: [
                  {
                    id: 'greeting',
                    kind: 'custom' as const,
                    name: 'Greeting',
                    condition: condition.data,
                  },
                ],
              }
            : node,
        ),
      };
    };

    await expect(
      pages.savePage(own.id, own.app, own.page, initial.revision, {
        name: initial.name,
        document: withState(foreign.id, 'value'),
      }),
    ).rejects.toThrow();
    await expect(
      pages.savePage(own.id, own.app, own.page, initial.revision, {
        name: initial.name,
        document: withState(local.id, 'missing'),
      }),
    ).rejects.toThrow();
    const saved = await pages.savePage(
      own.id,
      own.app,
      own.page,
      initial.revision,
      { name: initial.name, document: withState(local.id, 'value') },
    );
    expect(
      saved.document.nodes.find((node) => node.parentId === null)?.states,
    ).toMatchObject([{ id: 'greeting', kind: 'custom' }]);
  });

  it('start empty, and save in revisions that members can read', async () => {
    const { own, as, executionId } = await fixture();
    const posts = variable(
      'posts',
      own.page,
      tree('SELECT * FROM posts', own.collection),
    );

    expect(await as.owner.getVariables(own.id)).toMatchObject({
      revision: 0,
      variables: { version: 1, variables: [] },
    });
    expect(
      await as.owner.saveVariables(own.id, 0, document(posts)),
    ).toMatchObject({ revision: 1, variables: document(posts) });
    expect(await as.viewer.getVariables(own.id)).toMatchObject({
      revision: 1,
      variables: document(posts),
    });
    await expect(as.stranger.getVariables(own.id)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(
      await db
        .select({ executionId: auditEvents.executionId })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, own.id),
            eq(auditEvents.operation, 'project_variables.saved'),
          ),
        ),
    ).toEqual([{ executionId }]);
  });

  it('let owners and designers save, and no one else', async () => {
    const { own, as } = await fixture();

    expect(
      await as.designer.saveVariables(own.id, 0, document()),
    ).toMatchObject({ revision: 1 });

    for (const role of ['editor', 'viewer', 'stranger'] as const) {
      await expect(
        as[role].saveVariables(own.id, 1, document()),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }
  });

  it('refuse a save over a revision saved since', async () => {
    const { own, as } = await fixture();
    await as.owner.saveVariables(own.id, 0, document());

    await expect(
      as.designer.saveVariables(own.id, 0, document()),
    ).rejects.toMatchObject({ code: 'variables_conflict' });
    expect(
      await as.designer.saveVariables(own.id, 1, document()),
    ).toMatchObject({ revision: 2 });
  });

  it('check each query that changed against the project’s own collections', async () => {
    const { own, other, as } = await fixture();
    const elsewhere = variable(
      'elsewhere',
      own.page,
      tree('SELECT * FROM posts', other.collection),
    );
    const raw = variable('raw', own.page, {
      ...tree('SELECT * FROM posts', own.collection),
      where: { type: 'raw', sql: '1 = 1; DROP TABLE users' },
    });

    await expect(
      as.owner.saveVariables(own.id, 0, document(elsewhere)),
    ).rejects.toMatchObject({
      code: 'variable_query',
      details: { variable: 'elsewhere' },
    });
    await expect(
      as.owner.saveVariables(own.id, 0, document(raw)),
    ).rejects.toMatchObject({ code: 'variable_query' });
    expect(await as.owner.getVariables(own.id)).toMatchObject({ revision: 0 });
  });

  it('keep a saved query that its collection has outgrown', async () => {
    const { ids, own, as } = await fixture();
    const posts = variable(
      'posts',
      own.page,
      tree('SELECT * FROM posts', own.collection),
    );
    await as.owner.saveVariables(own.id, 0, document(posts));
    await createCollections(db, ids.owner).saveCollection(
      own.id,
      own.backend,
      own.posts.id,
      own.posts.revision,
      {
        name: 'Posts',
        fields: [
          ...own.posts.fields,
          { id: crypto.randomUUID(), name: 'Summary', type: 'text' },
        ],
      },
    );

    expect(
      await as.owner.saveVariables(
        own.id,
        1,
        document({ ...posts, name: 'all_posts' }),
      ),
    ).toMatchObject({ revision: 2 });
  });

  it('keep only the project’s own apps and pages in scopes', async () => {
    const { own, other, as } = await fixture();
    const posts: Variable = {
      ...variable(
        'posts',
        own.page,
        tree('SELECT * FROM posts', own.collection),
      ),
      scope: {
        project: false,
        apps: [own.app, other.app],
        pages: [own.page, other.page, crypto.randomUUID()],
      },
    };

    const saved = await as.owner.saveVariables(own.id, 0, document(posts));

    expect(saved.variables.variables[0]?.scope).toEqual({
      project: false,
      apps: [own.app],
      pages: [own.page],
    });
  });

  it('refuse two variables with one name', async () => {
    const { own, as } = await fixture();
    const query = tree('SELECT * FROM posts', own.collection);

    await expect(
      as.owner.saveVariables(
        own.id,
        0,
        document(
          variable('posts', own.page, query),
          variable('Posts', own.page, query),
        ),
      ),
    ).rejects.toThrow();
  });
});
