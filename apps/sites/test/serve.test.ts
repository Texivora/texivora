import { readdir, readFile } from 'node:fs/promises';
import { releaseKey } from '@texivora/kernel';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { releasePath, siteFromHost } from '../src/paths';
import { type SitesEnv, serveSite } from '../src/serve';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['SITES'],
  }),
);
const db = (await runtime.getD1Database('DB')) as unknown as D1Database;
const bucket = (await runtime.getR2Bucket('SITES')) as unknown as R2Bucket;
const env: SitesEnv = { DB: db, SITES: bucket, SITES_DOMAIN: 'texivora.app' };

beforeAll(async () => {
  const directory = new URL(
    '../../../packages/database/d1-migrations/',
    import.meta.url,
  );

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of (
      await readFile(new URL(filename, directory), 'utf8')
    )
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await db.prepare(statement).run();
    }
  }
});
afterAll(() => runtime.dispose());

// Creates a project with a site slug and a published release of the given
// files, the way a publish leaves them.
async function publishedSite(
  files: Record<string, string>,
  options: { type?: string; live?: boolean } = {},
) {
  const userId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const releaseId = crypto.randomUUID();
  const slug = `site-${projectId.slice(0, 8)}`;

  await db.batch([
    db
      .prepare('INSERT INTO users (id, name, email) VALUES (?, ?, ?)')
      .bind(userId, 'Owner', `${userId}@example.test`),
    db
      .prepare('INSERT INTO workspaces (id, name, owner_id) VALUES (?, ?, ?)')
      .bind(workspaceId, 'Sites', userId),
    db
      .prepare(
        'INSERT INTO applications (id, workspace_id, name, project_type) VALUES (?, ?, ?, ?)',
      )
      .bind(projectId, workspaceId, 'Launch', options.type ?? 'static-site'),
    // The project's default Web app and its site target share its ID.
    db
      .prepare('UPDATE part_targets SET site_slug = ? WHERE id = ?')
      .bind(slug, projectId),
  ]);
  await publishRelease(projectId, releaseId, userId, files);

  if (options.live === false) {
    await db
      .prepare('UPDATE part_targets SET live_release_id = NULL WHERE id = ?')
      .bind(projectId)
      .run();
  }

  return { slug, projectId, releaseId, userId, workspaceId };
}

async function publishRelease(
  projectId: string,
  releaseId: string,
  userId: string,
  files: Record<string, string>,
) {
  for (const [path, body] of Object.entries(files)) {
    await bucket.put(releaseKey(projectId, releaseId, path), body, {
      httpMetadata: {
        contentType: path.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : 'text/html; charset=utf-8',
      },
    });
  }

  await db.batch([
    db
      .prepare(
        "INSERT INTO project_releases (id, application_id, target_id, number, actor_id, renderer_version, pages, size) VALUES (?, ?, ?, (SELECT COALESCE(MAX(number), 0) + 1 FROM project_releases WHERE target_id = ?), ?, 1, '[]', 0)",
      )
      .bind(releaseId, projectId, projectId, projectId, userId),
    db
      .prepare('UPDATE part_targets SET live_release_id = ? WHERE id = ?')
      .bind(releaseId, projectId),
  ]);
}

function get(url: string, init?: RequestInit) {
  return serveSite(new Request(url, init), env);
}

const siteFiles = {
  'index.html': '<h1>Home</h1>',
  'about/index.html': '<h1>About</h1>',
  '_site/index.css': 'body{color:red}',
  '404.html': '<h1>Missing</h1>',
};

it('reads the site and release version from a single subdomain label', () => {
  expect(siteFromHost('launch.texivora.app', 'texivora.app')).toEqual({
    slug: 'launch',
    release: undefined,
  });
  expect(siteFromHost('LAUNCH.Texivora.App', 'texivora.app')).toMatchObject({
    slug: 'launch',
  });
  // A version address may also be an older site's own address.
  expect(siteFromHost('launch-v12.texivora.app', 'texivora.app')).toEqual({
    slug: 'launch-v12',
    release: { slug: 'launch', releaseNumber: 12 },
  });
  // Older sites keep addresses that are not version addresses at all.
  expect(siteFromHost('launch-v0.texivora.app', 'texivora.app')).toEqual({
    slug: 'launch-v0',
    release: undefined,
  });
  expect(siteFromHost('launch-v01.texivora.app', 'texivora.app')).toEqual({
    slug: 'launch-v01',
    release: undefined,
  });
  expect(siteFromHost('go-v1.texivora.app', 'texivora.app')).toEqual({
    slug: 'go-v1',
    release: undefined,
  });
  expect(siteFromHost('www-v2.texivora.app', 'texivora.app')).toEqual({
    slug: 'www-v2',
    release: undefined,
  });
  expect(siteFromHost('texivora.app', 'texivora.app')).toBeUndefined();
  expect(siteFromHost('a.b.texivora.app', 'texivora.app')).toBeUndefined();
  expect(siteFromHost('www.texivora.app', 'texivora.app')).toBeUndefined();
  expect(
    siteFromHost('launch.texivora.app.evil.test', 'texivora.app'),
  ).toBeUndefined();
});

it('maps URL paths to release files', () => {
  expect(releasePath('/')).toBe('index.html');
  expect(releasePath('/about')).toBe('about/index.html');
  expect(releasePath('/about/')).toBe('about/index.html');
  expect(releasePath('/_site/index.css')).toBe('_site/index.css');
  expect(releasePath('/%2e%2e/secret')).toBeUndefined();
  expect(releasePath('/a%2fb')).toBeUndefined();
  expect(releasePath('/%E0%A4%A')).toBeUndefined();
});

it('serves the live release with security headers and no cookies', async () => {
  const { slug } = await publishedSite(siteFiles);
  const home = await get(`https://${slug}.texivora.app/`);

  expect(home.status).toBe(200);
  expect(await home.text()).toBe('<h1>Home</h1>');
  expect(home.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
  expect(home.headers.get('Content-Security-Policy')).toContain(
    "default-src 'none'",
  );
  expect(home.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(home.headers.get('Set-Cookie')).toBeNull();

  const about = await get(`https://${slug}.texivora.app/about`);

  expect(await about.text()).toBe('<h1>About</h1>');

  const css = await get(`https://${slug}.texivora.app/_site/index.css`);

  expect(css.headers.get('Content-Type')).toBe('text/css; charset=utf-8');
});

it('answers HEAD without a body and refuses other methods', async () => {
  const { slug } = await publishedSite(siteFiles);
  const head = await get(`https://${slug}.texivora.app/`, { method: 'HEAD' });

  expect(head.status).toBe(200);
  expect(await head.text()).toBe('');

  const post = await get(`https://${slug}.texivora.app/`, { method: 'POST' });

  expect(post.status).toBe(405);
  expect(post.headers.get('Allow')).toBe('GET, HEAD');
});

it("uses the release's 404 page for missing paths", async () => {
  const { slug } = await publishedSite(siteFiles);
  const missing = await get(`https://${slug}.texivora.app/nowhere`);

  expect(missing.status).toBe(404);
  expect(await missing.text()).toBe('<h1>Missing</h1>');

  // The URL parser resolves dot segments itself, so check a decoded separator.
  const unsafe = await get(`https://${slug}.texivora.app/a%5Cindex.html`);

  expect(unsafe.status).toBe(404);
});

it("shows the release's Error page when a file cannot be read", async () => {
  const { slug } = await publishedSite({
    ...siteFiles,
    '500.html': '<h1>Broken</h1>',
  });
  const failing = {
    get: (key: string) =>
      key.endsWith('500.html')
        ? bucket.get(key)
        : Promise.reject(new Error('Storage is down.')),
  } as R2Bucket;
  const response = await serveSite(
    new Request(`https://${slug}.texivora.app/`),
    { ...env, SITES: failing },
  );

  expect(response.status).toBe(500);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.text()).toBe('<h1>Broken</h1>');
});

it('does not serve unknown, unpublished or unsupported sites', async () => {
  const unknown = await get('https://nobody-here.texivora.app/');

  expect(unknown.status).toBe(404);
  expect(await unknown.text()).toContain('Site not found');

  const unpublished = await publishedSite(siteFiles, { live: false });

  expect((await get(`https://${unpublished.slug}.texivora.app/`)).status).toBe(
    404,
  );

  const cms = await publishedSite(siteFiles, { type: 'cms' });

  expect((await get(`https://${cms.slug}.texivora.app/`)).status).toBe(404);

  const other = await get(`https://${unpublished.slug}.example.test/`);

  expect(other.status).toBe(404);
});

it("never serves another site's files", async () => {
  const first = await publishedSite({ 'index.html': 'first' });
  const second = await publishedSite({ 'index.html': 'second' });

  expect(await (await get(`https://${first.slug}.texivora.app/`)).text()).toBe(
    'first',
  );
  expect(await (await get(`https://${second.slug}.texivora.app/`)).text()).toBe(
    'second',
  );

  await bucket.put(
    releaseKey(second.projectId, second.releaseId, 'secret.html'),
    'secret',
  );

  expect(
    (await get(`https://${first.slug}.texivora.app/secret.html`)).status,
  ).toBe(404);
});

it('stops serving a site whose workspace is deleted', async () => {
  const site = await publishedSite(siteFiles);

  await db
    .prepare('UPDATE workspaces SET deleted_at = ? WHERE id = ?')
    .bind(Date.now(), site.workspaceId)
    .run();

  expect((await get(`https://${site.slug}.texivora.app/`)).status).toBe(404);
});

it('switches to a new release immediately and revalidates by ETag', async () => {
  const site = await publishedSite({ 'index.html': 'one' });
  const first = await get(`https://${site.slug}.texivora.app/`);
  const etag = first.headers.get('ETag')!;

  expect(first.headers.get('Cache-Control')).toBe(
    'public, max-age=0, must-revalidate',
  );

  const unchanged = await get(`https://${site.slug}.texivora.app/`, {
    headers: { 'If-None-Match': etag },
  });

  expect(unchanged.status).toBe(304);

  const nextRelease = crypto.randomUUID();
  await publishRelease(site.projectId, nextRelease, site.userId, {
    'index.html': 'two',
  });

  const updated = await get(`https://${site.slug}.texivora.app/`, {
    headers: { 'If-None-Match': etag },
  });

  expect(updated.status).toBe(200);
  expect(await updated.text()).toBe('two');
  expect(updated.headers.get('ETag')).not.toBe(etag);
});

it('serves each release at its version address while the site is published', async () => {
  const site = await publishedSite({ 'index.html': 'one' });
  const second = crypto.randomUUID();
  await publishRelease(site.projectId, second, site.userId, {
    'index.html': 'two',
  });

  expect(await (await get(`https://${site.slug}.texivora.app/`)).text()).toBe(
    'two',
  );
  expect(
    await (await get(`https://${site.slug}-v1.texivora.app/`)).text(),
  ).toBe('one');
  // The live release is served without a version in its address.
  const current = await get(`https://${site.slug}-v2.texivora.app/about/?a=1`);
  expect(current.status).toBe(307);
  expect(current.headers.get('Location')).toBe(
    `https://${site.slug}.texivora.app/about/?a=1`,
  );
  expect((await get(`https://${site.slug}-v3.texivora.app/`)).status).toBe(404);

  // Rolling back changes what the main address serves.
  await db
    .prepare('UPDATE part_targets SET live_release_id = ? WHERE id = ?')
    .bind(site.releaseId, site.projectId)
    .run();
  expect(await (await get(`https://${site.slug}.texivora.app/`)).text()).toBe(
    'one',
  );
  expect(
    await (await get(`https://${site.slug}-v2.texivora.app/`)).text(),
  ).toBe('two');
  expect((await get(`https://${site.slug}-v1.texivora.app/`)).status).toBe(307);

  await db
    .prepare('UPDATE part_targets SET live_release_id = NULL WHERE id = ?')
    .bind(site.projectId)
    .run();
  expect((await get(`https://${site.slug}-v2.texivora.app/`)).status).toBe(404);
});

it('sends visitors of an earlier release with live data to the live site', async () => {
  const site = await publishedSite({ 'index.html': 'deleted post' });
  await db
    .prepare("UPDATE project_releases SET collections = '[]' WHERE id = ?")
    .bind(site.releaseId)
    .run();
  await publishRelease(site.projectId, crypto.randomUUID(), site.userId, {
    'index.html': 'two',
  });

  const earlier = await get(`https://${site.slug}-v1.texivora.app/`);
  expect(earlier.status).toBe(307);
  expect(earlier.headers.get('Location')).toBe(
    `https://${site.slug}.texivora.app/`,
  );
});

it("never serves another site's release at a version address", async () => {
  const first = await publishedSite({ 'index.html': 'first' });
  const second = await publishedSite({ 'index.html': 'second' });

  // Each live release sends visitors to its own site's main address.
  expect(
    (await get(`https://${first.slug}-v1.texivora.app/`)).headers.get(
      'Location',
    ),
  ).toBe(`https://${first.slug}.texivora.app/`);
  expect(
    (await get(`https://${second.slug}-v1.texivora.app/`)).headers.get(
      'Location',
    ),
  ).toBe(`https://${second.slug}.texivora.app/`);
});

it('keeps serving a site whose slug predates version addresses', async () => {
  const older = await publishedSite({ 'index.html': 'older' });
  const legacy = await publishedSite({ 'index.html': 'legacy' });
  await db
    .prepare('UPDATE part_targets SET site_slug = ? WHERE id = ?')
    .bind(`${older.slug}-v1`, legacy.projectId)
    .run();

  expect(
    await (await get(`https://${older.slug}-v1.texivora.app/`)).text(),
  ).toBe('legacy');
  expect(await (await get(`https://${older.slug}.texivora.app/`)).text()).toBe(
    'older',
  );
});

it('serves older addresses that only look like version addresses', async () => {
  for (const label of ['v0', 'v01']) {
    const site = await publishedSite({ 'index.html': label });
    const slug = `${site.slug}-${label}`;
    await db
      .prepare('UPDATE part_targets SET site_slug = ? WHERE id = ?')
      .bind(slug, site.projectId)
      .run();

    expect(await (await get(`https://${slug}.texivora.app/`)).text()).toBe(
      label,
    );
  }

  // `go` is too short to be a site, so `go-v1` can only be this one.
  const short = await publishedSite({ 'index.html': 'short' });
  await db
    .prepare('UPDATE part_targets SET site_slug = ? WHERE id = ?')
    .bind('go-v1', short.projectId)
    .run();

  expect(await (await get('https://go-v1.texivora.app/')).text()).toBe('short');
});
