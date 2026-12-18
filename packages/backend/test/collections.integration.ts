import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  collectionItems,
  projectAssets,
  projectCollections,
  projectParts,
  user,
} from '@texivora/database/schema';
import type { ProjectRole } from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { createCollections, createManagement, createProjects } from './helpers';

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

const titleField = crypto.randomUUID();
const bodyField = crypto.randomUUID();
const coverField = crypto.randomUUID();
const linkField = crypto.randomUUID();
const oneField = [{ id: titleField, name: 'Title', type: 'text' }];
const postFields = [
  { id: titleField, name: 'Title', type: 'text', required: true },
  { id: bodyField, name: 'Body', type: 'long-text' },
  { id: coverField, name: 'Cover', type: 'image' },
  { id: linkField, name: 'Read more', type: 'link' },
];

/**
 * A project with a Backend part, shared with a designer, an editor and a
 * viewer, and an owner of another workspace.
 */
async function fixture() {
  const ids = {
    owner: crypto.randomUUID(),
    designer: crypto.randomUUID(),
    editor: crypto.randomUUID(),
    viewer: crypto.randomUUID(),
    stranger: crypto.randomUUID(),
  };
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Collections test',
    })),
  );
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name: 'Content',
  });
  await createManagement(db, ids.stranger).saveWorkspace({ name: 'Other' });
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
  const as = (role: keyof typeof ids) => createCollections(db, ids[role]);
  const posts = await as('owner').createCollection(project.id, backend!.id, {
    name: 'Posts',
    fields: postFields,
  });

  return { ids, workspace, project, partId: backend!.id, posts, as };
}

describe('collections', () => {
  it('gives a collection an address from its name, unless one is chosen', async () => {
    const { project, partId, posts, as } = await fixture();
    const owner = as('owner');

    expect(posts).toMatchObject({ name: 'Posts', slug: 'posts', revision: 1 });
    expect(
      await owner.createCollection(project.id, partId, {
        name: 'Posts',
        fields: oneField,
      }),
    ).toMatchObject({ slug: 'posts-2' });
    await expect(
      owner.createCollection(project.id, partId, {
        name: 'Articles',
        slug: 'posts',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'collection_slug_taken' });
    expect(
      (await owner.listCollections(project.id, partId))
        .map((collection) => collection.slug)
        .sort(),
    ).toEqual(['posts', 'posts-2']);
  });

  it('lets owners and designers change fields, and everyone shared read them', async () => {
    const { project, partId, posts, as } = await fixture();
    const saved = await as('designer').saveCollection(
      project.id,
      partId,
      posts.id,
      1,
      { name: 'Articles', fields: postFields.slice(0, 2) },
    );

    expect(saved).toMatchObject({
      name: 'Articles',
      slug: 'posts',
      revision: 2,
    });
    await expect(
      as('owner').saveCollection(project.id, partId, posts.id, 1, {
        name: 'Stale',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'collection_conflict' });

    for (const role of ['editor', 'viewer'] as const) {
      await expect(
        as(role).saveCollection(project.id, partId, posts.id, 2, {
          name: 'Taken over',
          fields: oneField,
        }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        as(role).createCollection(project.id, partId, {
          name: 'Mine',
          fields: oneField,
        }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      expect(
        await as(role).getCollection(project.id, partId, posts.id),
      ).toMatchObject({ name: 'Articles', fields: postFields.slice(0, 2) });
    }

    await expect(
      as('stranger').listCollections(project.id, partId),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('refuses fields that do not fit, and collections outside the Backend part', async () => {
    const { project, partId, as } = await fixture();
    const owner = as('owner');

    await expect(
      owner.createCollection(project.id, partId, {
        name: 'Broken',
        fields: [{ id: titleField, name: 'Title', type: 'colour' }],
      }),
    ).rejects.toThrow();
    // The Web app's part has the project's ID.
    await expect(
      owner.createCollection(project.id, project.id, {
        name: 'Elsewhere',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('closes collections while the Backend part is archived', async () => {
    const { ids, project, partId, as } = await fixture();
    await createProjects(db, ids.owner).archivePart(project.id, partId, 1);

    await expect(
      as('owner').listCollections(project.id, partId),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });
});

describe('items', () => {
  it('lets editors write, publish and delete items, with an audit for each', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Hello world' },
    });

    expect(item).toMatchObject({
      slug: 'hello-world',
      position: 0,
      revision: 1,
      draft: { [titleField]: 'Hello world' },
      published: null,
    });

    const saved = await editor.saveItem(
      project.id,
      partId,
      posts.id,
      item.id,
      1,
      { values: { [titleField]: 'Hello again', [bodyField]: 'Body' } },
    );
    expect(saved).toMatchObject({ slug: 'hello-again', revision: 2 });

    const published = await editor.publishItem(
      project.id,
      partId,
      posts.id,
      item.id,
      2,
    );
    expect(published).toMatchObject({
      revision: 2,
      publishedRevision: 2,
      published: { [titleField]: 'Hello again', [bodyField]: 'Body' },
    });

    await editor.unpublishItem(project.id, partId, posts.id, item.id);
    await editor.deleteItem(project.id, partId, posts.id, item.id, 2);
    expect(await editor.listItems(project.id, partId, posts.id)).toEqual({
      items: [],
      total: 0,
    });
    expect(
      (
        await db
          .select({ operation: auditEvents.operation })
          .from(auditEvents)
          .where(eq(auditEvents.applicationId, project.id))
      ).map((event) => event.operation),
    ).toEqual(
      expect.arrayContaining([
        'collection.created',
        'item.created',
        'item.saved',
        'item.published',
        'item.unpublished',
        'item.deleted',
      ]),
    );
  });

  it('shows viewers only published items and their published values', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const draft = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Draft' },
    });
    const live = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Live' },
    });
    await editor.publishItem(project.id, partId, posts.id, live.id, 1);
    await editor.saveItem(project.id, partId, posts.id, live.id, 1, {
      values: { [titleField]: 'Live, edited' },
    });
    const viewer = as('viewer');

    expect(
      (await viewer.listItems(project.id, partId, posts.id)).items,
    ).toEqual([
      expect.objectContaining({
        id: live.id,
        draft: null,
        published: { [titleField]: 'Live' },
      }),
    ]);
    // Viewers search what is published, not drafts.
    expect(
      await viewer.listItems(project.id, partId, posts.id, {
        search: 'edited',
      }),
    ).toEqual({ items: [], total: 0 });
    await expect(
      viewer.getItem(project.id, partId, posts.id, draft.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      viewer.createItem(project.id, partId, posts.id, { values: {} }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      as('stranger').listItems(project.id, partId, posts.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('keeps addresses apart, and a published item keeps its address', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const first = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Same' },
    });
    const second = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Same' },
    });
    const untitled = await editor.createItem(project.id, partId, posts.id, {
      values: {},
    });

    expect([first.slug, second.slug, untitled.slug]).toEqual([
      'same',
      'same-2',
      'item',
    ]);
    await expect(
      editor.saveItem(project.id, partId, posts.id, untitled.id, 1, {
        values: {},
        slug: 'same',
      }),
    ).rejects.toMatchObject({ code: 'item_slug_taken' });

    await editor.publishItem(project.id, partId, posts.id, first.id, 1);
    expect(
      await editor.saveItem(project.id, partId, posts.id, first.id, 1, {
        values: { [titleField]: 'Renamed' },
      }),
    ).toMatchObject({ slug: 'same' });
  });

  it('publishes only items with every required field filled in', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, {
      values: { [bodyField]: 'No title yet' },
    });

    await expect(
      editor.publishItem(project.id, partId, posts.id, item.id, 1),
    ).rejects.toMatchObject({
      code: 'item_incomplete',
      details: { fields: ['Title'] },
    });
  });

  it('refuses stale revisions', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'One' },
    });
    await editor.saveItem(project.id, partId, posts.id, item.id, 1, {
      values: { [titleField]: 'Two' },
    });

    for (const write of [
      () =>
        editor.saveItem(project.id, partId, posts.id, item.id, 1, {
          values: { [titleField]: 'Lost' },
        }),
      () => editor.publishItem(project.id, partId, posts.id, item.id, 1),
      () => editor.deleteItem(project.id, partId, posts.id, item.id, 1),
    ]) {
      await expect(write()).rejects.toMatchObject({
        code: 'revision_conflict',
      });
    }
  });

  it('points only at images and pages of its own project', async () => {
    const { ids, project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const assetId = crypto.randomUUID();
    await db.insert(projectAssets).values({
      id: assetId,
      applicationId: project.id,
      key: `assets/${assetId}`,
      name: 'cover.png',
      contentType: 'image/png',
      size: 10,
      width: 1,
      height: 1,
      actorId: ids.owner,
    });

    // The starter Home page has the project's ID.
    expect(
      await editor.createItem(project.id, partId, posts.id, {
        values: {
          [titleField]: 'Linked',
          [coverField]: assetId,
          [linkField]: { type: 'navigate', pageId: project.id },
        },
      }),
    ).toMatchObject({ draft: { [coverField]: assetId } });

    for (const values of [
      { [coverField]: crypto.randomUUID() },
      { [linkField]: { type: 'navigate', pageId: crypto.randomUUID() } },
    ]) {
      await expect(
        editor.createItem(project.id, partId, posts.id, { values }),
      ).rejects.toMatchObject({ code: 'item_reference_missing' });
    }
  });

  it('reads values of removed fields as empty, and drops them on the next save', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Kept', [bodyField]: 'Removed' },
    });
    await as('owner').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: [postFields[0]],
    });
    const stored = async () =>
      JSON.parse(
        (
          await db
            .select({ draft: collectionItems.draft })
            .from(collectionItems)
            .where(eq(collectionItems.id, item.id))
        )[0]!.draft,
      );

    expect(
      await editor.getItem(project.id, partId, posts.id, item.id),
    ).toMatchObject({ draft: { [titleField]: 'Kept' } });
    expect(await stored()).toHaveProperty(bodyField);

    await editor.saveItem(project.id, partId, posts.id, item.id, 1, {
      values: { [titleField]: 'Kept', [bodyField]: 'Removed' },
    });
    expect(await stored()).toEqual({ [titleField]: 'Kept' });
  });

  it('reorders items only with every item listed once', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const [a, b, c] = await Promise.all(
      ['A', 'B', 'C'].map((title) =>
        editor.createItem(project.id, partId, posts.id, {
          values: { [titleField]: title },
        }),
      ),
    );

    await editor.reorderItems(project.id, partId, posts.id, [
      c!.id,
      a!.id,
      b!.id,
    ]);
    expect(
      (await editor.listItems(project.id, partId, posts.id)).items.map(
        (item) => item.id,
      ),
    ).toEqual([c!.id, a!.id, b!.id]);

    for (const order of [
      [a!.id, b!.id],
      [a!.id, a!.id, b!.id],
    ]) {
      await expect(
        editor.reorderItems(project.id, partId, posts.id, order),
      ).rejects.toMatchObject({ code: 'collection_conflict' });
    }
  });

  it('searches, sorts and pages items on the server', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');

    for (const [title, body] of [
      ['banana', 'yellow'],
      ['Apple', 'red 100%'],
      ['cherry', ''],
    ] as const) {
      await editor.createItem(project.id, partId, posts.id, {
        values: { [titleField]: title, [bodyField]: body },
      });
    }

    await editor.createItem(project.id, partId, posts.id, { values: {} });
    const titles = async (query: Parameters<typeof editor.listItems>[3]) =>
      (await editor.listItems(project.id, partId, posts.id, query)).items.map(
        (item) => item.draft?.[titleField] ?? null,
      );

    expect(await titles({ sort: titleField })).toEqual([
      'Apple',
      'banana',
      'cherry',
      null,
    ]);
    expect(await titles({ sort: titleField, direction: 'desc' })).toEqual([
      'cherry',
      'banana',
      'Apple',
      null,
    ]);
    expect(await titles({ search: 'YELL' })).toEqual(['banana']);
    // Wildcards are searched for as written.
    expect(await titles({ search: '0%' })).toEqual(['Apple']);
    expect(await titles({ search: '_' })).toEqual([]);
    expect(
      await editor.listItems(project.id, partId, posts.id, {
        sort: titleField,
        page: 2,
        pageSize: 3,
      }),
    ).toMatchObject({ total: 4, items: [{ draft: {} }] });
    // Longer than the 50 bytes D1 allows a LIKE pattern.
    expect(await titles({ search: 'y'.repeat(200) })).toEqual([]);
  });

  it('searches and sorts by values as their fields read them', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');

    for (const title of ['First', 'Second']) {
      await editor.createItem(project.id, partId, posts.id, {
        values: { [titleField]: title, [bodyField]: '12 apples' },
      });
    }

    // Body becomes a number: its old text reads, searches and sorts as empty.
    await as('designer').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: postFields.map((field) =>
        field.id === bodyField ? { ...field, type: 'number' } : field,
      ),
    });
    await editor.createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Third', [bodyField]: 7 },
    });
    const titles = async (query: Parameters<typeof editor.listItems>[3]) =>
      (await editor.listItems(project.id, partId, posts.id, query)).items.map(
        (item) => item.draft?.[titleField],
      );

    expect(await titles({ search: 'apples' })).toEqual([]);
    expect(await titles({ search: '7' })).toEqual(['Third']);
    expect((await titles({ sort: bodyField }))[0]).toBe('Third');
    expect((await titles({ sort: bodyField, direction: 'desc' }))[0]).toBe(
      'Third',
    );
  });

  it('reads a collection saved without fields', async () => {
    const { project, partId, posts, as } = await fixture();
    await db
      .update(projectCollections)
      .set({ fields: '[]' })
      .where(eq(projectCollections.id, posts.id));

    expect(await as('viewer').listCollections(project.id, partId)).toEqual([
      expect.objectContaining({ id: posts.id, fields: [] }),
    ]);
  });

  it('deletes several items at once, or none when one is gone', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const [a, b, c] = await Promise.all(
      ['A', 'B', 'C'].map((title) =>
        editor.createItem(project.id, partId, posts.id, {
          values: { [titleField]: title },
        }),
      ),
    );

    await expect(
      as('viewer').deleteItems(project.id, partId, posts.id, [a!.id]),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await editor.deleteItems(project.id, partId, posts.id, [a!.id, b!.id]);
    await expect(
      editor.deleteItems(project.id, partId, posts.id, [b!.id, c!.id]),
    ).rejects.toMatchObject({ code: 'collection_conflict' });
    expect(
      (await editor.listItems(project.id, partId, posts.id)).items.map(
        (item) => item.id,
      ),
    ).toEqual([c!.id]);
    expect(
      await db
        .select({ operation: auditEvents.operation })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, project.id),
            eq(auditEvents.operation, 'items.deleted'),
          ),
        ),
    ).toHaveLength(1);
  });

  it('hides the items of a deleted collection', async () => {
    const { project, partId, posts, as } = await fixture();
    await as('editor').createItem(project.id, partId, posts.id, {
      values: { [titleField]: 'Gone' },
    });
    await as('designer').deleteCollection(project.id, partId, posts.id, 1);

    await expect(
      as('editor').listItems(project.id, partId, posts.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(await as('owner').listCollections(project.id, partId)).toEqual([]);
  });
});
