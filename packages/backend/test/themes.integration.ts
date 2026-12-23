import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  projectReleases,
  user,
} from '@texivora/database/schema';
import {
  createPageDocument,
  type PageDocument,
  releaseKey,
  starterTheme,
} from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import {
  createManagement,
  createPages,
  createProjects,
  createSites,
  createThemes,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['SITES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const bucket = (await runtime.getR2Bucket('SITES')) as unknown as R2Bucket;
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

async function fixture() {
  const ownerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, clientId, strangerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Themes test',
    })),
  );
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Themes',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Brand', description: '', start: 'web-app-with-backend' },
  );
  await db
    .insert(applicationGrants)
    .values({ applicationId: project.id, userId: clientId, role: 'viewer' });
  const executionId = crypto.randomUUID();

  return {
    project,
    ownerId,
    executionId,
    owner: createThemes(db, ownerId, executionId),
    client: createThemes(db, clientId),
    stranger: createThemes(db, strangerId),
    pages: createPages(db, ownerId),
    sites: createSites(db, ownerId, bucket),
  };
}

// The Home page with its root filled by the primary color token.
function tokenPage(token = 'tok_color_primary'): PageDocument {
  const document = createPageDocument();
  const [root] = document.nodes;

  return {
    ...document,
    nodes: [{ ...root!, appearance: { fill: { token } } }],
  };
}

function withoutColor(id: string) {
  const theme = starterTheme();

  return { ...theme, colors: theme.colors.filter((token) => token.id !== id) };
}

async function body(key: string) {
  return (await bucket.get(key))?.text();
}

it('starts every new project with the starter theme, readable by its clients', async () => {
  const { owner, client, stranger, project } = await fixture();

  expect(await owner.getTheme(project.id)).toMatchObject({
    revision: 1,
    theme: starterTheme(),
  });
  expect(await client.getTheme(project.id)).toMatchObject({ revision: 1 });
  await expect(stranger.getTheme(project.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
});

it('saves new revisions for owners only, refusing stale and invalid ones', async () => {
  const { owner, client, project, executionId } = await fixture();
  const theme = { ...starterTheme(), colorScheme: 'dark' as const };

  expect(await owner.saveTheme(project.id, 1, theme)).toMatchObject({
    revision: 2,
    theme,
  });
  expect(await owner.getTheme(project.id)).toMatchObject({
    revision: 2,
    theme: { colorScheme: 'dark' },
  });
  await expect(owner.saveTheme(project.id, 1, theme)).rejects.toMatchObject({
    code: 'theme_conflict',
  });
  await expect(client.saveTheme(project.id, 2, theme)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await expect(
    owner.saveTheme(project.id, 2, { ...theme, colors: 'red' }),
  ).rejects.toThrow();
  expect(
    await db
      .select({ executionId: auditEvents.executionId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'project_theme.saved'),
        ),
      ),
  ).toEqual([{ executionId }]);
});

it('reads a website for designers only, up to a limit, and records it', async () => {
  const { owner, client, project, ownerId } = await fixture();
  const send = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (address) =>
      String(address).includes('dns-query')
        ? Response.json({ Answer: [{ type: 1, data: '93.184.215.14' }] })
        : new Response('<style>body { background: #fffaf0 }</style><p>Hi</p>', {
            headers: { 'content-type': 'text/html' },
          }),
    );

  try {
    await expect(
      client.readWebsite(project.id, 'acme.com'),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      owner.readWebsite(project.id, 'localhost'),
    ).rejects.toMatchObject({ details: { reason: 'address' } });
    expect(send).not.toHaveBeenCalled();

    expect(await owner.readWebsite(project.id, 'acme.com')).toMatchObject({
      site: 'acme.com',
      theme: { colors: [{ role: 'background', light: '#fffaf0' }, {}] },
    });
    const read = and(
      eq(auditEvents.applicationId, project.id),
      eq(auditEvents.operation, 'project_theme.website_read'),
    );
    const [event] = await db.select().from(auditEvents).where(read);
    expect(event).toMatchObject({ actorId: ownerId });

    // Another workspace of the same owner has the same limit.
    for (let index = 1; index < 30; index += 1) {
      await db
        .insert(auditEvents)
        .values({ ...event!, id: crypto.randomUUID() });
    }

    const other = await createManagement(db, ownerId).saveWorkspace({
      name: 'Other',
    });
    const second = await createProjects(db, ownerId).createProject(other.id, {
      name: 'Second',
      description: '',
      start: 'web-app-with-backend',
    });
    send.mockClear();
    await expect(
      owner.readWebsite(second.id, 'acme.com'),
    ).rejects.toMatchObject({ details: { reason: 'limit' } });
    expect(send).not.toHaveBeenCalled();
  } finally {
    send.mockRestore();
  }
});

it('refuses to delete a token a saved page uses, and deletes unused ones', async () => {
  const { owner, pages, project } = await fixture();
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: tokenPage(),
  });

  await expect(
    owner.saveTheme(project.id, 1, withoutColor('tok_color_primary')),
  ).rejects.toMatchObject({
    code: 'theme_token_in_use',
    details: { pages: ['Home'] },
    message: expect.stringContaining(': Home.'),
  });
  expect(
    await owner.saveTheme(project.id, 1, withoutColor('tok_color_border')),
  ).toMatchObject({ revision: 2 });
});

it('publishes with the saved theme and records its revision', async () => {
  const { pages, sites, project } = await fixture();
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: tokenPage(),
  });
  const { release } = await sites.publish(project.id, project.id, {
    siteSlug: `theme-${crypto.randomUUID().slice(0, 8)}`,
  });

  expect(
    await db
      .select({ themeRevision: projectReleases.themeRevision })
      .from(projectReleases)
      .where(eq(projectReleases.id, release.id)),
  ).toEqual([{ themeRevision: 1 }]);
  expect(
    await body(releaseKey(project.id, release.id, '_site/_theme.css')),
  ).toContain('--tx-color-tok_color_primary:#4f46e5');
  expect(
    await body(releaseKey(project.id, release.id, 'index.html')),
  ).toContain('href="/_site/_theme.css"');
  expect(await sites.listReleases(project.id, project.id)).toMatchObject({
    live: { themeRevision: 1 },
  });
});

it('refuses to publish a page that uses a token the theme no longer has', async () => {
  const { pages, sites, project } = await fixture();
  // Saving a page does not check its tokens, so one can name a token the
  // theme does not have.
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: tokenPage('tok_color_gone'),
  });

  await expect(
    sites.publish(project.id, project.id, {
      siteSlug: `theme-${crypto.randomUUID().slice(0, 8)}`,
    }),
  ).rejects.toMatchObject({
    code: 'theme_token_missing',
    details: { pages: ['Home'] },
  });
});

it('refuses to publish a token of the wrong kind for its field', async () => {
  const { pages, sites, project } = await fixture();
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: tokenPage('tok_space_md'),
  });

  await expect(
    sites.publish(project.id, project.id, {
      siteSlug: `theme-${crypto.randomUUID().slice(0, 8)}`,
    }),
  ).rejects.toMatchObject({ code: 'theme_token_missing' });
});

it('saves unrelated theme changes while a page refers to a missing token', async () => {
  const { owner, pages, project } = await fixture();
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: tokenPage('tok_color_gone'),
  });

  expect(
    await owner.saveTheme(project.id, 1, {
      ...starterTheme(),
      colorScheme: 'dark',
    }),
  ).toMatchObject({ revision: 2 });
});

it('does not put an older theme live when the theme is saved during a publish', async () => {
  const { owner, ownerId, project } = await fixture();
  let saved = false;
  // Saves the theme once the publish has rendered and starts uploading.
  const racing = new Proxy(bucket, {
    get(target, property) {
      if (property === 'put') {
        return async (...args: Parameters<R2Bucket['put']>) => {
          if (!saved) {
            saved = true;
            await owner.saveTheme(project.id, 1, starterTheme());
          }

          return target.put(...args);
        };
      }

      const value = Reflect.get(target, property);

      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const sites = createSites(db, ownerId, racing);

  await expect(
    sites.publish(project.id, project.id, {
      siteSlug: `theme-${crypto.randomUUID().slice(0, 8)}`,
    }),
  ).rejects.toMatchObject({ code: 'theme_conflict' });
});

it('republishes live sites that publish automatically after a theme save', async () => {
  const { owner, sites, project } = await fixture();

  expect(await sites.publishProjectAfterSave(project.id)).toEqual([]);

  await sites.publish(project.id, project.id, {
    siteSlug: `theme-${crypto.randomUUID().slice(0, 8)}`,
    autoPublish: true,
  });
  await owner.saveTheme(project.id, 1, starterTheme());

  expect(await sites.publishProjectAfterSave(project.id)).toEqual([
    { partId: project.id, published: true, releaseNumber: 2 },
  ]);
  expect(await sites.listReleases(project.id, project.id)).toMatchObject({
    live: { number: 2, themeRevision: 2 },
  });
});
