import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  collectionItems,
  partTargets,
  projectAssets,
  projectParts,
  sourceAnswers,
  user,
} from '@texivora/database/schema';
import {
  createPageDocument,
  createVariablesDocument,
  emptyLayout,
  type PageNode,
  releaseKey,
  releaseSourceKey,
  requestPages,
  requestPagesFile,
  type ValueSource,
  type Variable,
  type VariableInput,
} from '@texivora/kernel';
import { parseQuery } from '@texivora/queries';
import { and, eq, getTableColumns } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import { renderVisit } from '../src/sites';
import {
  createAssets,
  createCollections,
  createComponents,
  createManagement,
  createPages,
  createProjects,
  createRole,
  createSiteData,
  createSites,
  createSourceAnswers,
  createVariables,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['SITES', 'IMAGES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const bucket = (await runtime.getR2Bucket('SITES')) as unknown as R2Bucket;
const images = (await runtime.getR2Bucket('IMAGES')) as unknown as R2Bucket;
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
afterEach(() => vi.unstubAllGlobals());

const titleField = crypto.randomUUID();
const photoField = crypto.randomUUID();
const hug = { width: { mode: 'hug' }, height: { mode: 'hug' } } as const;

// A 2×1 PNG.
const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);

/** Answers for the internet from these pages, and notes what was asked. */
function internet(pages: Record<string, () => Response | Promise<Response>>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (address: string) => {
    if (address.startsWith('https://cloudflare-dns.com/')) {
      return Response.json({ Answer: [{ type: 1, data: '93.184.215.14' }] });
    }

    asked.push(address);

    return pages[address]?.() ?? new Response(null, { status: 404 });
  });

  return asked;
}

/** What a page keeps of a link preview. */
const previewSource = {
  plugin: 'Link preview',
  author: 'Texivora',
  key: 'preview',
};

/**
 * A project whose home page lists its Posts in cards filled from a variable,
 * with one published post, one draft and one development post.
 */
async function fixture(
  sql = 'SELECT title FROM posts ORDER BY title',
  inputs: Record<string, VariableInput> = {},
) {
  const ownerId = crypto.randomUUID();
  await db.insert(user).values({
    id: ownerId,
    email: `${ownerId}@example.test`,
    name: 'Site data test',
  });
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Content',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Blog', description: '', start: 'web-app-with-backend' },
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
  const collections = createCollections(db, ownerId);
  const posts = await collections.createCollection(project.id, partId, {
    name: 'Posts',
    fields: [
      { id: titleField, name: 'Title', type: 'text' },
      { id: photoField, name: 'Photo', type: 'image' },
    ],
  });
  await db
    .update(collectionItems)
    .set({ deletedAt: new Date() })
    .where(eq(collectionItems.applicationId, project.id));

  function add(
    title: string,
    environment: 'development' | 'live' = 'live',
    photo?: string,
  ) {
    return collections.createItem(project.id, partId, posts.id, environment, {
      values: {
        [titleField]: title,
        ...(photo && { [photoField]: photo }),
      },
    });
  }

  function publishPost(item: { id: string; revision: number }) {
    return collections.publishItem(
      project.id,
      partId,
      posts.id,
      item.id,
      item.revision,
    );
  }

  const hello = await add('Hello world');
  await publishPost(hello);
  const draft = await add('Secret draft');
  await add('Development sample', 'development');

  const parsed = parseQuery(sql, [posts]);

  if (!parsed.query) {
    throw new Error(parsed.problem.message);
  }

  const variable: Variable = {
    id: crypto.randomUUID(),
    name: 'All posts',
    source: {
      type: 'query',
      query: JSON.parse(JSON.stringify(parsed.query)),
      inputs,
    },
    scope: { project: true, apps: [], pages: [] },
    loading: 'automatic',
  };
  const variables = createVariables(db, ownerId);
  await variables.saveVariables(project.id, 0, {
    ...createVariablesDocument(),
    variables: [variable],
  });

  const component = crypto.randomUUID();
  await createComponents(db, ownerId).saveComponents(project.id, 0, {
    version: 1,
    components: [
      {
        id: component,
        name: 'Post card',
        scope: { apps: [project.id] },
        props: [
          { id: 'title', name: 'Title', kind: 'text', default: 'Placeholder' },
        ],
        design: {
          ...createPageDocument(),
          nodes: [
            {
              id: 'card',
              parentId: null,
              type: 'rectangle',
              text: '',
              layout: emptyLayout,
              ...hug,
            },
            {
              id: 'title',
              parentId: 'card',
              type: 'text',
              variant: 'heading',
              text: 'Placeholder',
              ...hug,
              links: { text: [{ prop: 'title' }] },
            },
          ],
        },
      },
    ],
  });

  const pages = createPages(db, ownerId);

  async function savePage(revision: number, ...nodes: PageNode[]) {
    const empty = createPageDocument();

    return pages.savePage(project.id, project.id, project.id, revision, {
      name: 'Home',
      document: { ...empty, nodes: [...empty.nodes, ...nodes] },
    });
  }

  await savePage(1, {
    id: 'cards',
    parentId: 'root',
    type: 'component',
    component,
    ...hug,
    fill: {
      variable: variable.id,
      props: { title: { column: titleField } },
      list: { direction: 'vertical', gap: 8 },
    },
  });

  const sites = createSites(db, ownerId, bucket, undefined, images);

  async function publish() {
    const { release } = await sites.publish(project.id, project.id, {
      siteSlug: `site-${project.id.slice(0, 8)}`,
    });

    return release;
  }

  /** The titles a release's home page shows, checking its stylesheet exists. */
  async function titles(releaseId: string) {
    const key = (path: string) => releaseKey(project.id, releaseId, path);
    const html = await (await bucket.get(key('index.html')))!.text();
    const sheet = /href="\/(_site\/index\.[^"]+)"/.exec(html)![1]!;

    expect(await bucket.head(key(sheet))).not.toBeNull();

    return [...html.matchAll(/<h2 class="text">([^<]*)<\/h2>/g)].map(
      (match) => match[1],
    );
  }

  function follow() {
    return createSiteData(db, ownerId, bucket, images).renderAfterChange(
      project.id,
      [posts.id],
    );
  }

  async function upload(name: string) {
    const image = await createAssets(db, ownerId, images).uploadAsset(
      project.id,
      { name, bytes: png, contentType: 'image/png', width: 2, height: 1 },
    );

    return image.id;
  }

  return {
    ownerId,
    project,
    upload,
    partId,
    posts,
    collections,
    variables,
    variable,
    component,
    pages,
    savePage,
    sites,
    draft,
    hello,
    add,
    publishPost,
    publish,
    titles,
    follow,
  };
}

describe('published pages with live data', () => {
  it('show published live items only', async () => {
    const { publish, titles, project } = await fixture();
    const release = await publish();

    expect(await titles(release.id)).toEqual(['Hello world']);

    // Nothing a visitor can fetch says anything about the others.
    const { objects } = await bucket.list({ prefix: `sites/${project.id}/` });
    const files = await Promise.all(
      objects.map(async (object) => (await bucket.get(object.key))!.text()),
    );
    expect(files.join()).not.toMatch(/Secret draft|Development sample/);
  });

  it('follow items as they are published, taken back and deleted', async () => {
    const site = await fixture();
    const { collections, project, partId, posts } = site;
    const release = await site.publish();

    await site.publishPost(site.draft);
    expect(await site.follow()).toEqual({ updated: true });
    expect(await site.titles(release.id)).toEqual([
      'Hello world',
      'Secret draft',
    ]);

    // Saving a draft shows nothing until it is published.
    const changed = await collections.saveItem(
      project.id,
      partId,
      posts.id,
      'live',
      site.hello.id,
      1,
      { values: { [titleField]: 'Hello again' } },
    );
    await site.follow();
    expect(await site.titles(release.id)).toContain('Hello world');
    await site.publishPost(changed);
    await site.follow();
    expect(await site.titles(release.id)).toEqual([
      'Hello again',
      'Secret draft',
    ]);

    await collections.unpublishItem(
      project.id,
      partId,
      posts.id,
      site.draft.id,
    );
    await site.follow();
    expect(await site.titles(release.id)).toEqual(['Hello again']);

    await collections.deleteItem(
      project.id,
      partId,
      posts.id,
      'live',
      changed.id,
      changed.revision,
    );
    await site.follow();
    expect(await site.titles(release.id)).toEqual([]);
  });

  it('go live for who may only publish, and show them no drafts', async () => {
    const f = await fixture();
    await f.publish();
    const publisherId = crypto.randomUUID();
    await db.insert(user).values({
      id: publisherId,
      email: `${publisherId}@example.test`,
      name: 'Publisher',
    });
    const roleId = await createRole(db, f.ownerId, f.project.workspaceId, {
      name: 'Publisher',
      startsWith: 'nothing',
      except: ['workspace.publishSite'],
    });
    await db.insert(applicationGrants).values({
      applicationId: f.project.id,
      userId: publisherId,
      role: 'viewer',
      roleId,
    });

    const { release } = await createSites(
      db,
      publisherId,
      bucket,
      undefined,
      images,
    ).publish(f.project.id, f.project.id, {});
    expect(await f.titles(release.id)).toEqual(['Hello world']);

    const collections = createCollections(db, publisherId);
    await expect(
      collections.createCollection(f.project.id, f.partId, {
        name: 'Mine',
        fields: [{ id: crypto.randomUUID(), name: 'Title', type: 'text' }],
      }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(
      (
        await collections.listItems(f.project.id, f.partId, f.posts.id, 'live')
      ).items.map(({ id }) => id),
    ).toEqual([f.hello.id]);
  });

  it('keep a release’s pages, and go live again with the data of now', async () => {
    const site = await fixture();
    const first = await site.publish();
    await site.savePage(2);
    const second = await site.publish();
    expect(second.number).toBe(2);

    // Only the live release follows its data, and this one shows none.
    await site.publishPost(site.draft);
    expect(await site.follow()).toBeNull();
    expect(await site.titles(first.id)).toEqual(['Hello world']);

    await site.sites.restoreRelease(site.project.id, site.project.id, first.id);
    expect(await site.titles(first.id)).toEqual([
      'Hello world',
      'Secret draft',
    ]);
    expect(
      (await site.sites.listReleases(site.project.id, site.project.id))
        .releases,
    ).toMatchObject([
      { number: 2, liveData: false },
      { number: 1, liveData: true },
    ]);
  });

  it('say which of them use a field, which then reads as empty once erased', async () => {
    const site = await fixture('SELECT * FROM posts ORDER BY title');
    const first = await site.publish();
    await site.savePage(2);
    await site.publish();

    function using(fieldId: string) {
      return site.sites.releasesUsingField(
        site.project.id,
        site.posts.id,
        fieldId,
      );
    }

    expect(await using(titleField)).toMatchObject({
      apps: [{ partId: site.project.id, live: null, older: [1] }],
      unchecked: 0,
    });
    // Its query reads every field, but its pages show no photo.
    expect(await using(photoField)).toEqual({ apps: [], unchecked: 0 });

    // Someone from another workspace learns nothing about them.
    const outsider = await fixture();
    await expect(
      outsider.sites.releasesUsingField(
        site.project.id,
        site.posts.id,
        titleField,
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(
      await outsider.sites.releasesUsingField(
        outsider.project.id,
        site.posts.id,
        titleField,
      ),
    ).toEqual({ apps: [], unchecked: 0 });

    const saved = await site.collections.saveCollection(
      site.project.id,
      site.partId,
      site.posts.id,
      site.posts.revision,
      {
        name: 'Posts',
        fields: [
          { id: photoField, name: 'Photo', type: 'image', required: false },
        ],
      },
    );
    await site.sites.restoreRelease(site.project.id, site.project.id, first.id);
    expect(await using(titleField)).toMatchObject({
      apps: [{ live: 1, older: [] }],
    });
    expect(await site.titles(first.id)).toEqual(['Hello world']);

    await site.collections.eraseField(
      site.project.id,
      site.partId,
      site.posts.id,
      titleField,
      saved.revision,
    );
    await site.follow();
    expect(await site.titles(first.id)).toEqual(['']);

    // A release whose source is gone is never taken for one that is safe.
    await bucket.delete(releaseSourceKey(site.project.id, first.id));
    expect(await using(titleField)).toEqual({ apps: [], unchecked: 1 });
  });

  it('publishes only the filtered and limited rows of a list in query order', async () => {
    const site = await fixture(
      "SELECT * FROM posts WHERE title != 'Secret draft' ORDER BY title DESC LIMIT 2",
    );
    await site.publishPost(site.draft);
    await site.publishPost(await site.add('Another post'));
    await site.publishPost(await site.add('Latest post'));
    await site.savePage(
      2,
      {
        id: 'posts',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
        list: { variable: site.variable.id },
      },
      {
        id: 'title',
        parentId: 'posts',
        type: 'text',
        variant: 'heading',
        text: 'Title',
        ...hug,
        links: {
          text: [{ variable: site.variable.id, column: titleField }, ' (post)'],
        },
      },
    );
    const release = await site.publish();

    expect(await site.titles(release.id)).toEqual([
      'Latest post (post)',
      'Hello world (post)',
    ]);
  });

  it('draw what an item gives an element of a plugin, and follow it', async () => {
    const site = await fixture('SELECT title, photo FROM posts ORDER BY title');
    const [own, photo] = [await site.upload('Own'), await site.upload('Photo')];
    await site.publishPost(await site.add('A photo', 'live', photo));
    const card = (id: string): PageNode => ({
      id,
      parentId: 'list',
      type: 'plugin',
      plugin: { name: 'Link card', author: 'Texivora' },
      props: { look: 'image', image: { type: 'asset', assetId: own } },
      data: {
        title: { variable: site.variable.id, column: titleField },
        image: { variable: site.variable.id, column: photoField },
      },
      ...hug,
    });
    const list: PageNode = {
      id: 'list',
      parentId: 'root',
      type: 'rectangle',
      text: '',
      layout: { ...emptyLayout, direction: 'vertical' },
      list: { variable: site.variable.id },
      ...hug,
    };
    await site.savePage(2, list, card('card'));
    const release = await site.publish();

    const cards = async () => {
      const page = await bucket.get(
        releaseKey(site.project.id, release.id, 'index.html'),
      );

      return [
        ...(await page!.text()).matchAll(
          /<img[^>]* src="[^"]*\/([^/"]+)\.png"[^>]*>.*?<strong[^>]*>([^<]*)</g,
        ),
      ].map(([, image, title]) => [title, image]);
    };

    // One without a photo shows the element's own.
    expect(await cards()).toEqual([
      ['A photo', photo],
      ['Hello world', own],
    ]);

    await site.publishPost(await site.add('Later <b>'));
    expect(await site.follow()).toEqual({ updated: true });
    expect((await cards()).at(-1)).toEqual(['Later &lt;b&gt;', own]);
  });

  it('draw what a rule about each item gives, and no more than that', async () => {
    const site = await fixture('SELECT title, photo FROM posts ORDER BY title');
    const [photo, usual] = [
      await site.upload('Photo'),
      await site.upload('Usual'),
    ];
    await site.publishPost(await site.add('A photo', 'live', photo));
    await site.publishPost(await site.add('Nothing'));
    const title = { variable: site.variable.id, column: titleField };
    const conditions = (
      settings: NonNullable<ValueSource['settings']>,
    ): ValueSource => ({
      source: { plugin: 'Conditions', author: 'Texivora', key: 'conditions' },
      inputs: {
        title,
        photo: { variable: site.variable.id, column: photoField },
        usual: { value: { type: 'asset', assetId: usual } },
        none: { value: 'none' },
        yes: { value: true },
      },
      settings,
    });
    const card = (settings: object): PageNode => ({
      id: 'card',
      parentId: 'list',
      type: 'plugin',
      plugin: { name: 'Link card', author: 'Texivora' },
      props: { look: 'image' },
      data: {
        title,
        image: conditions({ ...settings, otherwise: null }),
      },
      ...hug,
    });
    const list: PageNode = {
      id: 'list',
      parentId: 'root',
      type: 'rectangle',
      text: '',
      layout: { ...emptyLayout, direction: 'vertical' },
      list: { variable: site.variable.id },
      ...hug,
    };

    await expect(
      site.savePage(2, list, card({ rules: 'none' })),
    ).rejects.toThrow('Conditions can’t have these settings');

    await site.savePage(
      2,
      list,
      card({
        rules: [
          {
            join: 'and',
            checks: [{ input: 'photo', is: 'notEmpty' }],
            gives: 'photo',
          },
          {
            join: 'and',
            checks: [{ input: 'title', is: 'contains', than: 'world' }],
            gives: 'usual',
          },
        ],
      }),
      {
        id: 'note',
        parentId: 'list',
        type: 'text',
        variant: 'paragraph',
        text: 'Own words',
        links: {
          text: [
            'Item: ',
            conditions({
              rules: [
                {
                  join: 'and',
                  checks: [{ input: 'photo', is: 'notEmpty' }],
                  gives: 'title',
                },
              ],
              otherwise: 'none',
            }),
          ],
        },
        visible: conditions({
          rules: [
            {
              join: 'and',
              checks: [{ input: 'title', is: 'contains', than: 'world' }],
              gives: null,
            },
          ],
          otherwise: 'yes',
        }),
        ...hug,
      },
    );
    const release = await site.publish();
    const page = await bucket.get(
      releaseKey(site.project.id, release.id, 'index.html'),
    );
    const html = await page!.text();
    // It is left out of the file, not only out of sight.
    expect([...html.matchAll(/Item: [^<]*/g)].map(([words]) => words)).toEqual([
      'Item: A photo',
      'Item: none',
    ]);
    const cards = html
      .split('<strong')
      .slice(0, -1)
      .map((html) => /<img[^>]* src="[^"]*\/([^/"]+)\.png"/.exec(html)?.[1]);

    // A photo, Hello world, Nothing.
    expect(cards).toEqual([photo, usual, undefined]);
  });

  it('show what a link says about itself where an item has no picture', async () => {
    const site = await fixture('SELECT title, photo FROM posts ORDER BY title');
    const photo = await site.upload('Photo');
    const [page, gone, own] = [
      'https://a.example.com/',
      'https://b.example.com/',
      'https://c.example.com/',
    ];
    await site.publishPost(await site.add(page));
    await site.publishPost(await site.add(gone));
    await site.publishPost(await site.add(own, 'live', photo));
    const pages: Record<string, () => Response> = {
      [page]: () =>
        new Response('<meta property="og:image" content="/share.png">', {
          headers: { 'content-type': 'text/html' },
        }),
      [`${page}share.png`]: () => new Response(png),
    };
    const asked = internet(pages);
    const title = { variable: site.variable.id, column: titleField };
    const rules = [
      {
        join: 'and',
        checks: [{ input: 'photo', is: 'notEmpty' }],
        gives: 'photo',
      },
    ];
    await site.savePage(
      2,
      {
        id: 'list',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: { ...emptyLayout, direction: 'vertical' },
        list: { variable: site.variable.id },
        ...hug,
      },
      {
        id: 'card',
        parentId: 'list',
        type: 'plugin',
        plugin: { name: 'Link card', author: 'Texivora' },
        props: { look: 'image' },
        data: {
          title,
          image: {
            source: {
              plugin: 'Conditions',
              author: 'Texivora',
              key: 'conditions',
            },
            inputs: {
              photo: { variable: site.variable.id, column: photoField },
              preview: {
                source: previewSource,
                inputs: { link: title },
                settings: { part: 'image' },
              },
            },
            settings: { rules, otherwise: 'preview' },
          },
        },
        ...hug,
      },
    );
    const release = await site.publish();

    const shownPictures = async () => {
      const html = await bucket.get(
        releaseKey(site.project.id, release.id, 'index.html'),
      );

      return (await html!.text())
        .split('<strong')
        .slice(0, -1)
        .map((card) => /<img[^>]* src="[^"]*\/([^/"]+)\.png"/.exec(card)?.[1]);
    };

    const [unlinked, preview, ...others] = await shownPictures();

    // The first title is no link.
    expect(unlinked).toBeUndefined();
    expect(preview).toEqual(expect.any(String));
    expect(others).toEqual([undefined, photo]);
    // The rule found a picture for the last link, so nobody asked about it.
    expect(asked).toEqual(expect.arrayContaining([page, gone]));
    expect(asked).not.toContain(own);

    const library = await createAssets(db, site.ownerId, images).listAssets(
      site.project.id,
    );
    expect(library.map(({ id }) => id)).toEqual([photo]);

    // An answer still used by the page keeps its image even after 90 days.
    const old = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000);
    await db
      .update(sourceAnswers)
      .set({ askedAt: old, usedAt: old })
      .where(
        and(
          eq(sourceAnswers.applicationId, site.project.id),
          eq(sourceAnswers.question, page),
        ),
      );
    await db
      .update(projectAssets)
      .set({ createdAt: old })
      .where(eq(projectAssets.applicationId, site.project.id));
    // The site follows its items without asking about known links again.
    delete pages[page];
    asked.length = 0;
    await site.publishPost(await site.add('https://a.example.com/#later'));
    expect(await site.follow()).toEqual({ updated: true });
    expect((await shownPictures()).slice(1, 3)).toEqual([preview, preview]);
    expect(asked).toEqual([]);
  });

  it('only starts one preview fetch for simultaneous requests for the same link', async () => {
    const site = await fixture();
    const page = 'https://a.example.com/';
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Response>();
    const asked = internet({
      [page]: () => {
        started.resolve();

        return response.promise;
      },
    });
    const request = () =>
      createSourceAnswers(db, site.ownerId, images).readAnswer(
        site.project.id,
        {
          source: previewSource,
          question: page,
        },
      );

    const first = request();
    await Promise.race([started.promise, first]);

    try {
      await expect(request()).resolves.toEqual({ answer: null });
      expect(asked).toEqual([page]);
    } finally {
      response.resolve(
        new Response('<title>A page</title>', {
          headers: { 'content-type': 'text/html' },
        }),
      );
      await first;
    }

    const known = { answer: { title: 'A page', site: 'a.example.com' } };
    await expect(first).resolves.toEqual(known);
    await expect(request()).resolves.toEqual(known);
    expect(asked).toEqual([page]);
  });

  it('only ask about links for someone who can change the page', async () => {
    const site = await fixture();
    const page = 'https://a.example.com/';
    const asked = internet({
      [page]: () =>
        new Response('<title>A page</title>', {
          headers: { 'content-type': 'text/html' },
        }),
    });
    const [viewerId, strangerId] = [crypto.randomUUID(), crypto.randomUUID()];
    await db.insert(user).values(
      [viewerId, strangerId].map((id) => ({
        id,
        email: `${id}@example.test`,
        name: 'Someone else',
      })),
    );
    await db.insert(applicationGrants).values({
      applicationId: site.project.id,
      userId: viewerId,
      role: 'viewer',
    });
    const ask = (actorId: string, question = page) =>
      createSourceAnswers(db, actorId, images).readAnswer(site.project.id, {
        source: previewSource,
        question,
      });
    const known = { answer: { title: 'A page', site: 'a.example.com' } };

    expect(await ask(viewerId)).toEqual({ answer: null });
    expect(asked).toEqual([]);
    expect(await ask(site.ownerId)).toEqual(known);
    expect(await ask(viewerId)).toEqual(known);
    expect(await ask(site.ownerId, 'https://localhost/')).toEqual({
      answer: null,
    });
    await expect(ask(strangerId)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(asked).toEqual([page]);
  });

  it('refuse what plugins do with data that only a visit knows', async () => {
    const site = await fixture('SELECT title FROM posts WHERE title = :title');
    const title = { variable: site.variable.id, column: titleField };
    await site.savePage(2, {
      id: 'badge',
      parentId: 'root',
      type: 'plugin',
      plugin: { name: 'Badge', author: 'Texivora' },
      props: { look: 'soft' },
      data: { text: { variable: site.variable.id, column: titleField } },
      ...hug,
    });

    await expect(site.publish()).rejects.toMatchObject({
      code: 'plugin_element_visit',
    });

    await site.savePage(3, {
      id: 'secret',
      parentId: 'root',
      type: 'text',
      variant: 'paragraph',
      text: 'Only for some',
      visible: {
        source: { plugin: 'Conditions', author: 'Texivora', key: 'conditions' },
        inputs: { title, yes: { value: true } },
        settings: {
          rules: [
            {
              join: 'and',
              checks: [{ input: 'title', is: 'notEmpty' }],
              gives: 'yes',
            },
          ],
          otherwise: null,
        },
      },
      ...hug,
    });

    await expect(site.publish()).rejects.toMatchObject({
      code: 'plugin_element_visit',
    });
  });

  it('refuse a page when nothing can tell whether an element shows', async () => {
    const site = await fixture();
    const address: Variable = {
      ...site.variable,
      id: crypto.randomUUID(),
      name: 'Address',
      source: { type: 'parameter', from: 'path', name: 'slug', sample: '' },
    };
    await site.variables.saveVariables(site.project.id, 1, {
      ...createVariablesDocument(),
      variables: [site.variable, address],
    });
    await site.savePage(2, {
      id: 'secret',
      parentId: 'root',
      type: 'text',
      variant: 'paragraph',
      text: 'Only for some',
      visible: { variable: address.id, column: 'value' },
      ...hug,
    });

    await expect(site.publish()).rejects.toMatchObject({
      code: 'visibility_unknown',
    });
  });

  it('take the images of withdrawn items off the site', async () => {
    const site = await fixture('SELECT title, photo FROM posts ORDER BY title');
    const [own, withdrawn] = [
      await site.upload('Own'),
      await site.upload('Withdrawn'),
    ];
    const item = await site.add('A photo', 'live', withdrawn);
    await site.publishPost(item);
    const picture = {
      type: 'image',
      alt: '',
      fit: 'cover',
      width: { mode: 'fixed', value: 20 },
      height: { mode: 'fixed', value: 10 },
    } as const;
    await site.savePage(
      2,
      { ...picture, id: 'own', parentId: 'root', assetId: own },
      {
        ...picture,
        id: 'photo',
        parentId: 'root',
        assetId: own,
        links: { image: { variable: site.variable.id, column: photoField } },
      },
    );
    const release = await site.publish();

    const served = async () => {
      const { objects } = await bucket.list({
        prefix: releaseKey(site.project.id, release.id, '_site/images/'),
      });

      return objects.map((object) =>
        object.key.split('/').at(-1)!.replace('.png', ''),
      );
    };

    expect((await served()).sort()).toEqual([own, withdrawn].sort());

    await site.collections.unpublishItem(
      site.project.id,
      site.partId,
      site.posts.id,
      item.id,
    );
    expect(await site.follow()).toEqual({ updated: true });
    expect(await served()).toEqual([own]);
  });

  it('go live again only while their collections exist', async () => {
    const site = await fixture();
    const first = await site.publish();
    await site.savePage(2);
    const second = await site.publish();
    await site.collections.deleteCollection(
      site.project.id,
      site.partId,
      site.posts.id,
      site.posts.revision,
    );

    await expect(
      site.sites.restoreRelease(site.project.id, site.project.id, first.id),
    ).rejects.toMatchObject({
      code: 'release_collection_missing',
      message: expect.stringContaining('Posts'),
    });
    expect(
      await site.sites.listReleases(site.project.id, site.project.id),
    ).toMatchObject({ liveReleaseId: second.id });
  });

  it('say when a variable they show was changed since', async () => {
    const site = await fixture();
    await site.publish();
    const changed = async () =>
      (await site.sites.listReleases(site.project.id, site.project.id))
        .variablesChanged;

    async function save(revision: number, ...variables: Variable[]) {
      await site.variables.saveVariables(site.project.id, revision, {
        ...createVariablesDocument(),
        variables,
      });
    }

    expect(await changed()).toBe(false);
    // A new name shows nowhere on the site, and one no page uses neither.
    await save(
      1,
      { ...site.variable, name: 'Renamed' },
      {
        ...site.variable,
        id: crypto.randomUUID(),
        name: 'Other',
      },
    );
    expect(await changed()).toBe(false);

    const parsed = parseQuery('SELECT title FROM posts ORDER BY title DESC', [
      site.posts,
    ]);
    await save(2, {
      ...site.variable,
      source: {
        type: 'query',
        query: JSON.parse(JSON.stringify(parsed.query)),
        inputs: {},
      },
    });
    expect(await changed()).toBe(true);
    await site.publish();
    expect(await changed()).toBe(false);
  });

  it('never read another project’s items', async () => {
    const first = await fixture();
    const second = await fixture();
    await second.publishPost(second.draft);
    const release = await first.publish();

    expect(await first.titles(release.id)).toEqual(['Hello world']);
    // A change in one project never touches the other's sites.
    expect(
      await createSiteData(
        db,
        crypto.randomUUID(),
        bucket,
        images,
      ).renderAfterChange(second.project.id, [first.posts.id]),
    ).toBeNull();
  });

  it('never publish a sample of the page’s address', async () => {
    const site = await fixture('SELECT title FROM posts WHERE title = :title', {
      title: { type: 'search', name: 'title', sample: 'Hello world' },
    });
    const release = await site.publish();
    const html = await (await bucket.get(
      releaseKey(site.project.id, release.id, 'index.html'),
    ))!.text();

    expect(html).not.toContain('Hello world');
    expect(
      await db
        .select({ live: partTargets.liveReleaseId })
        .from(partTargets)
        .where(eq(partTargets.id, site.project.id)),
    ).toEqual([{ live: release.id }]);
  });

  it('answer a visit with the rows its address asks for', async () => {
    // Without a chosen source, a parameter reads the search by its own name.
    const site = await fixture(
      'SELECT title, photo FROM posts WHERE title = :title',
    );
    const release = await site.publish();
    const visit = async (title: string) =>
      renderVisit(
        { DB: binding as unknown as D1Database, SITES: bucket },
        { projectId: site.project.id, releaseId: release.id },
        { pageId: site.project.id, search: new Map([['title', title]]) },
        (await list()).data,
      );
    const list = async () =>
      requestPages.parse(
        await (await bucket.get(
          releaseSourceKey(site.project.id, release.id, requestPagesFile),
        ))!.json(),
      );
    const before = await list();

    expect(before.pages).toMatchObject([
      { id: site.project.id, slug: '', parameters: ['title'], clock: false },
    ]);
    expect(await visit('Hello world')).toMatchObject({
      status: 'ready',
      body: expect.stringContaining('>Hello world</h2>'),
    });

    // A draft, a sample and text written as SQL find nothing.
    for (const title of ['Secret draft', 'Development sample', "' OR 1=1 --"]) {
      expect(await visit(title)).toMatchObject({
        status: 'ready',
        body: expect.not.stringContaining('<h2'),
      });
    }

    // A change names the data anew. A photo no page shows stays private.
    const photo = await site.upload('photo.png');
    await site.publishPost(await site.add('With photo', 'live', photo));
    await site.follow();

    expect((await list()).data).not.toBe(before.data);
    expect(await visit('With photo')).toMatchObject({
      body: expect.stringContaining('>With photo</h2>'),
    });

    const files = await bucket.list({
      prefix: releaseKey(site.project.id, release.id, ''),
    });
    expect(files.objects.some(({ key }) => key.includes(photo))).toBe(false);
  });

  it('draw an element of a plugin that first shows on a visit', async () => {
    const site = await fixture('SELECT title FROM posts WHERE title = :title');
    await site.savePage(
      2,
      {
        id: 'posts',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
        list: { variable: site.variable.id },
      },
      {
        id: 'badge',
        parentId: 'posts',
        type: 'plugin',
        plugin: { name: 'Badge', author: 'Texivora' },
        props: { text: 'Found', look: 'soft' },
        ...hug,
      },
    );
    const release = await site.publish();
    const { data } = requestPages.parse(
      await (await bucket.get(
        releaseSourceKey(site.project.id, release.id, requestPagesFile),
      ))!.json(),
    );

    expect(
      await renderVisit(
        { DB: binding as unknown as D1Database, SITES: bucket },
        { projectId: site.project.id, releaseId: release.id },
        {
          pageId: site.project.id,
          search: new Map([['title', 'Hello world']]),
        },
        data,
      ),
    ).toMatchObject({ body: expect.stringContaining('>Found<') });
  });

  it('publish the images a visit shows, until the data changes', async () => {
    const site = await fixture(
      'SELECT title, photo FROM posts WHERE title = :title',
    );
    const [icon, photo, other] = await Promise.all(
      ['icon.png', 'photo.png', 'other.png'].map(site.upload),
    );
    const components = createComponents(db, site.ownerId);
    const { components: saved } = await components.getComponents(
      site.project.id,
    );
    const [card] = saved.components;
    // The card has a fixed icon, and a photo of its item.
    await components.saveComponents(site.project.id, 1, {
      ...saved,
      components: [
        {
          ...card!,
          props: [
            ...card!.props,
            { id: 'photo', name: 'Photo', default: null },
          ],
          design: {
            ...card!.design,
            nodes: [
              ...card!.design.nodes,
              {
                id: 'icon',
                parentId: 'card',
                type: 'image',
                assetId: icon!,
                alt: '',
                fit: 'cover',
                width: { mode: 'fixed', value: 20 },
                height: { mode: 'fixed', value: 20 },
              },
              // A placed prop becomes an image when its value is one.
              {
                id: 'photo',
                parentId: 'card',
                type: 'text',
                variant: 'paragraph',
                text: 'Photo',
                ...hug,
                links: { text: [{ prop: 'photo' }] },
              },
            ],
          },
        },
      ],
    });
    await site.savePage(2, {
      id: 'cards',
      parentId: 'root',
      type: 'component',
      component: site.component,
      ...hug,
      fill: {
        variable: site.variable.id,
        props: {
          title: { column: titleField },
          photo: { column: photoField },
        },
        list: { direction: 'vertical', gap: 8 },
      },
    });
    await site.publishPost(await site.add('With photo', 'live', photo));
    await site.publishPost(await site.add('Other', 'live', other));
    const release = await site.publish();
    const held = async () =>
      (
        await bucket.list({
          prefix: releaseKey(site.project.id, release.id, '_site/'),
        })
      ).objects
        .map(({ key }) => key.split('_site/')[1]!)
        .filter((path) => path.endsWith('.png'))
        .toSorted();
    const visit = (dataName: string) =>
      renderVisit(
        { DB: binding as unknown as D1Database, SITES: bucket },
        { projectId: site.project.id, releaseId: release.id },
        { pageId: site.project.id, search: new Map([['title', 'With photo']]) },
        dataName,
      );

    expect(await held()).toEqual([]);
    const page = await visit('first');
    const shown = [icon!, photo!].map((id) => `visits/first/${id}.png`);
    expect(await held()).toEqual(shown.toSorted());

    for (const path of shown) {
      expect(page).toMatchObject({
        body: expect.stringContaining(`src="/_site/${path}"`),
      });
    }

    await site.follow();
    expect(await held()).toEqual([]);
    await visit('second');
    expect(await held()).toHaveLength(2);
  });

  it('say which pages read the time', async () => {
    const site = await fixture(
      "SELECT title FROM posts WHERE created_at <= datetime('now', '+1 day')",
    );
    const release = await site.publish();

    expect(await site.titles(release.id)).toEqual(['Hello world']);
    expect(
      await (await bucket.get(
        releaseSourceKey(site.project.id, release.id, requestPagesFile),
      ))!.json(),
    ).toMatchObject({ pages: [{ parameters: [], clock: true }] });
  });

  it('publish a page for each item, linked from its card, and follow them', async () => {
    const site = await fixture('SELECT * FROM posts ORDER BY title');
    const { project, posts } = site;
    const parsed = parseQuery(
      'SELECT * FROM posts WHERE slug = :slug LIMIT 1',
      [posts],
    );
    const current: Variable = {
      ...site.variable,
      id: crypto.randomUUID(),
      name: 'Current post',
      source: {
        type: 'query',
        query: JSON.parse(JSON.stringify(parsed.query)),
        inputs: {
          slug: { type: 'path', name: 'slug', sample: 'development-sample' },
        },
      },
    };
    await site.variables.saveVariables(project.id, 1, {
      ...createVariablesDocument(),
      variables: [site.variable, current],
    });

    const post = await site.pages.createPage(project.id, project.id, 'Post');
    const empty = createPageDocument();
    const card = {
      id: 'cards',
      parentId: 'root',
      type: 'component',
      component: site.component,
      ...hug,
    } as const;
    const saved = await site.pages.savePage(
      project.id,
      project.id,
      post.id,
      post.revision,
      {
        name: 'Post',
        document: {
          ...empty,
          itemsOf: posts.id,
          nodes: [
            ...empty.nodes,
            {
              ...card,
              fill: {
                variable: current.id,
                props: { title: { column: titleField } },
              },
            },
          ],
        },
      },
    );
    await site.savePage(2, {
      ...card,
      action: { type: 'navigate', pageId: post.id },
      fill: {
        variable: site.variable.id,
        props: { title: { column: titleField } },
        list: { direction: 'vertical', gap: 8 },
      },
    });

    const release = await site.publish();

    async function page(path: string) {
      const file = await bucket.get(releaseKey(project.id, release.id, path));

      return file && file.text();
    }

    expect(await page('index.html')).toContain(
      'href="/posts/hello-world/" aria-label="Hello world"',
    );

    const hello = await page('posts/hello-world/index.html');
    expect(hello).toContain('>Hello world</h2>');
    expect(hello).toContain('<title>Hello world · ');
    expect(await page('posts/secret-draft/index.html')).toBeNull();
    expect(await page('posts/development-sample/index.html')).toBeNull();

    // Publishing an item adds its page; taking one back removes it.
    await site.publishPost(site.draft);
    expect(await site.follow()).toEqual({ updated: true });
    expect(await page('posts/secret-draft/index.html')).toContain(
      '>Secret draft</h2>',
    );
    expect(await page('index.html')).toContain('href="/posts/secret-draft/"');

    await site.collections.unpublishItem(
      project.id,
      site.partId,
      posts.id,
      site.hello.id,
    );
    expect(await site.follow()).toEqual({ updated: true });
    expect(await page('posts/hello-world/index.html')).toBeNull();

    // People edit the part before the item.
    const renamed = await site.pages.savePage(
      project.id,
      project.id,
      post.id,
      saved.revision,
      { name: 'Post', slug: '/news/blog/', document: saved.document },
    );
    expect(renamed.slug).toBe('news/blog');
    const moved = await site.publish();
    expect(
      await bucket.head(
        releaseKey(project.id, moved.id, 'news/blog/secret-draft/index.html'),
      ),
    ).not.toBeNull();
  });

  it('refuse item pages that hold too much together', async () => {
    const site = await fixture('SELECT * FROM posts');
    const { project, posts } = site;
    const columns = Object.values(getTableColumns(collectionItems)).map(
      ({ name }) => name,
    );
    const copied = columns.map((name) =>
      ['id', 'slug'].includes(name) ? `"${name}" || '-' || value` : `"${name}"`,
    );

    // 300 published posts, each with a page that lists them all.
    await binding
      .prepare(
        `WITH RECURSIVE counter(value) AS (SELECT 1 UNION ALL SELECT value + 1 FROM counter WHERE value < 299)
         INSERT INTO collection_items (${columns.map((name) => `"${name}"`).join(', ')})
         SELECT ${copied.join(', ')} FROM collection_items, counter WHERE id = ?`,
      )
      .bind(site.hello.id)
      .run();
    const post = await site.pages.createPage(project.id, project.id, 'Post');
    const empty = createPageDocument();
    await site.pages.savePage(project.id, project.id, post.id, post.revision, {
      name: 'Post',
      document: {
        ...empty,
        itemsOf: posts.id,
        nodes: [
          ...empty.nodes,
          {
            id: 'cards',
            parentId: 'root',
            type: 'component',
            component: site.component,
            ...hug,
            fill: {
              variable: site.variable.id,
              props: { title: { column: titleField } },
              list: { direction: 'vertical', gap: 8 },
            },
          },
        ],
      },
    });

    await expect(site.publish()).rejects.toMatchObject({
      code: 'page_data_limit',
    });
  });

  it('refuse to publish a page whose data is gone', async () => {
    const site = await fixture();
    await site.variables.saveVariables(site.project.id, 1, {
      ...createVariablesDocument(),
      variables: [],
    });

    await expect(site.publish()).rejects.toMatchObject({
      code: 'page_data_broken',
      message: expect.stringContaining('Home'),
    });
  });
});
