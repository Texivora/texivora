import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  collectionItems,
  projectParts,
  user,
} from '@texivora/database/schema';
import type { ItemEnvironment, ProjectRole } from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createCollections,
  createManagement,
  createProjects,
  createQueries,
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

const nameField = crypto.randomUUID();
const titleField = crypto.randomUUID();
const priceField = crypto.randomUUID();
const publishedField = crypto.randomUUID();
const authorField = crypto.randomUUID();
const users = ['owner', 'designer', 'editor', 'viewer', 'stranger'] as const;

/**
 * A project whose Backend part has Authors and Posts, a post's Author
 * pointing at an author, shared with a designer, an editor and a viewer.
 * The samples new collections start with are removed.
 */
async function fixture() {
  const ids = Object.fromEntries(
    users.map((role) => [role, crypto.randomUUID()]),
  ) as Record<(typeof users)[number], string>;
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Queries test',
    })),
  );
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name: 'Content',
  });
  const project = await createProjects(db, ids.owner).createProject(
    workspace.id,
    { name: 'Blog', description: '', start: 'web-app-with-backend' },
  );
  const roles: ProjectRole[] = ['designer', 'editor', 'viewer'];
  await db.insert(applicationGrants).values(
    roles.map((role) => ({
      applicationId: project.id,
      userId: ids[role],
      role,
    })),
  );
  const [backend] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, project.id),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const partId = backend!.id;
  const owner = createCollections(db, ids.owner);
  const authors = await owner.createCollection(project.id, partId, {
    name: 'Authors',
    fields: [{ id: nameField, name: 'Name', type: 'text' }],
  });
  const posts = await owner.createCollection(project.id, partId, {
    name: 'Posts',
    fields: [
      { id: titleField, name: 'Title', type: 'text' },
      { id: priceField, name: 'Price', type: 'number' },
      { id: publishedField, name: 'Published', type: 'boolean' },
      {
        id: authorField,
        name: 'Author',
        type: 'reference',
        collectionId: authors.id,
      },
    ],
  });
  await db
    .update(collectionItems)
    .set({ deletedAt: new Date() })
    .where(eq(collectionItems.applicationId, project.id));

  const designer = createCollections(db, ids.designer);

  async function add(collectionId: string, values: Record<string, unknown>) {
    return designer.createItem(
      project.id,
      partId,
      collectionId,
      'development',
      {
        values,
      },
    );
  }

  const ada = await add(authors.id, { [nameField]: 'Ada' });
  await add(posts.id, {
    [titleField]: 'Cheap',
    [priceField]: 5,
    [publishedField]: true,
    [authorField]: ada.id,
  });
  await add(posts.id, {
    [titleField]: 'Dear',
    [priceField]: 50,
    [publishedField]: false,
  });

  function preview(
    role: (typeof users)[number],
    query: string,
    input: {
      environment?: ItemEnvironment;
      parameters?: Record<string, string>;
      steps?: string[];
    } = {},
  ) {
    return createQueries(db, ids[role]).previewQuery(project.id, partId, {
      query,
      parameters: input.parameters ?? {},
      steps: input.steps ?? [],
      ...(input.environment && { environment: input.environment }),
    });
  }

  return { ids, project, partId, posts, preview };
}

describe('query previews', () => {
  it('defaults to development data and reads live drafts only when explicitly selected', async () => {
    const { project, partId, posts, ids, preview } = await fixture();
    const editor = createCollections(db, ids.editor);
    const live = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Live', [priceField]: 1 },
    });
    await editor.publishItem(project.id, partId, posts.id, live.id, 1);

    const result = await preview(
      'designer',
      'SELECT title, price, published FROM posts ORDER BY price',
    );

    expect(result).toMatchObject({
      status: 'ready',
      columns: [
        { key: titleField, name: 'Title', type: 'text' },
        { key: priceField, name: 'Price', type: 'number' },
        { key: publishedField, name: 'Published', type: 'boolean' },
      ],
      rows: [
        ['Cheap', 5, true],
        ['Dear', 50, false],
      ],
      truncated: false,
      counts: [],
    });
    const draft = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values: { [titleField]: 'Unpublished', [priceField]: 2 } },
    );
    expect(draft.id).toBeTruthy();
    expect(
      await preview('designer', 'SELECT title FROM posts ORDER BY price', {
        environment: 'live',
      }),
    ).toMatchObject({ status: 'ready', rows: [['Live'], ['Unpublished']] });
    await expect(
      preview('stranger', 'SELECT title FROM posts', { environment: 'live' }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      preview('editor', 'SELECT title FROM posts', { environment: 'live' }),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('joins along reference fields', async () => {
    const { preview } = await fixture();

    expect(
      await preview(
        'owner',
        'SELECT p.title, a.name FROM posts AS p LEFT JOIN authors AS a ON a.id = p.author ORDER BY p.title',
      ),
    ).toMatchObject({
      status: 'ready',
      rows: [
        ['Cheap', 'Ada'],
        ['Dear', null],
      ],
    });
  });

  it('lets only owners and designers preview', async () => {
    const { preview } = await fixture();

    for (const role of ['owner', 'designer'] as const) {
      expect(await preview(role, 'SELECT title FROM posts')).toMatchObject({
        status: 'ready',
      });
    }

    for (const role of ['editor', 'viewer', 'stranger'] as const) {
      await expect(
        preview(role, 'SELECT title FROM posts'),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }
  });

  it("names only the part's own collections", async () => {
    const { preview } = await fixture();
    const other = await fixture();

    // The other project's collections have the same names but other IDs.
    expect(
      await other.preview('owner', 'SELECT title FROM posts'),
    ).toMatchObject({ status: 'ready', rows: [['Cheap'], ['Dear']] });
    expect(
      await preview('owner', 'SELECT * FROM project_collections'),
    ).toMatchObject({
      status: 'invalid',
      problem: { message: expect.stringContaining('project_collections') },
    });
    expect(await preview('owner', 'SELECT * FROM items')).toMatchObject({
      status: 'invalid',
    });
  });

  it('refuses writes and other statements', async () => {
    const { preview } = await fixture();

    for (const query of [
      'DELETE FROM posts',
      "UPDATE posts SET title = 'x'",
      'PRAGMA table_info(collection_items)',
      "ATTACH DATABASE 'x' AS x",
      'SELECT 1; DELETE FROM posts',
    ]) {
      expect(await preview('owner', query)).toMatchObject({
        status: 'invalid',
      });
    }
  });

  it('hides deleted collections and items', async () => {
    const { project, partId, posts, ids, preview } = await fixture();

    // The samples the collections started with are deleted.
    expect(await preview('owner', 'SELECT count(*) FROM posts')).toMatchObject({
      status: 'ready',
      rows: [[2]],
    });
    await createCollections(db, ids.owner).deleteCollection(
      project.id,
      partId,
      posts.id,
      1,
    );
    expect(await preview('owner', 'SELECT title FROM posts')).toMatchObject({
      status: 'invalid',
    });
  });

  it('binds parameters as what they compare with', async () => {
    const { preview } = await fixture();
    const query = 'SELECT title FROM posts WHERE price > :least';

    expect(
      await preview('owner', query, { parameters: { least: '10' } }),
    ).toMatchObject({ status: 'ready', rows: [['Dear']] });
    expect(
      await preview('owner', 'SELECT title FROM posts WHERE published = :on', {
        parameters: { on: 'yes' },
      }),
    ).toMatchObject({ status: 'ready', rows: [['Cheap']] });
    // A parameter left empty is null, which matches nothing.
    expect(await preview('owner', query)).toMatchObject({
      status: 'ready',
      rows: [],
    });
    // Text is never read as SQL.
    expect(
      await preview('owner', 'SELECT title FROM posts WHERE title = :name', {
        parameters: { name: "Cheap' OR 1 = 1 --" },
      }),
    ).toMatchObject({ status: 'ready', rows: [] });
  });

  it('computes as SQLite does, and caps a negative limit', async () => {
    const { preview } = await fixture();

    expect(
      await preview(
        'owner',
        'SELECT 5 / 2 AS i, 5 / 2.0 AS r, -(-2) AS n FROM posts LIMIT 1',
      ),
    ).toMatchObject({ status: 'ready', rows: [[2, 2.5, 2]] });
    // SQLite reads a negative limit as none.
    expect(
      await preview('owner', 'SELECT title FROM posts LIMIT -1 OFFSET 1'),
    ).toMatchObject({ status: 'ready', rows: [expect.any(Array)] });
  });

  it('counts the rows each step leaves', async () => {
    const { preview } = await fixture();

    expect(
      await preview('owner', 'SELECT title FROM posts WHERE price > :least', {
        parameters: { least: '10' },
        steps: [
          'SELECT * FROM posts',
          'SELECT * FROM posts WHERE price > :least',
          'SELECT * FROM nowhere',
        ],
      }),
    ).toMatchObject({ status: 'ready', counts: [2, 1, null] });
  });

  it('returns at most 1,000 rows and says when there were more', async () => {
    const { project, posts, preview } = await fixture();
    await binding
      .prepare(
        `INSERT INTO collection_items (id, collection_id, application_id, environment, slug, position, draft) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) SELECT lower(hex(randomblob(16))), ?1, ?2, 'development', 'filler-' || i, 100 + i, '{}' FROM n`,
      )
      .bind(posts.id, project.id)
      .run();

    const result = await preview('owner', 'SELECT slug FROM posts');

    expect(result).toMatchObject({ status: 'ready', truncated: true });
    expect(result.status === 'ready' && result.rows.length).toBe(1000);
    expect(
      await preview('owner', 'SELECT slug FROM posts LIMIT 10'),
    ).toMatchObject({ status: 'ready', truncated: false });
  });

  it('says where a query is wrong', async () => {
    const { preview } = await fixture();

    expect(await preview('owner', 'SELECT nope FROM posts')).toMatchObject({
      status: 'invalid',
      problem: {
        message: expect.stringContaining('nope'),
        from: 7,
        to: 11,
      },
    });
  });
});
