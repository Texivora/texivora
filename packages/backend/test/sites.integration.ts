import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  formerSiteSlugs,
  partTargets,
  projectPages,
  projectReleases,
  user,
} from '@texivora/database/schema';
import { server as fontsServer } from '@texivora/fonts-plugin/server';
import {
  createPageDocument,
  makeComponent,
  type PageDocument,
  pageDocumentVersion,
  releaseKey,
  type StartingPoint,
} from '@texivora/kernel';
import { rendererVersion } from '@texivora/page-renderer';
import { server as seoServer } from '@texivora/seo-plugin/server';
import { and, asc, eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  createAssets,
  createComponents,
  createFonts,
  createManagement,
  createPages,
  createPluginServers,
  createProjects,
  createRedirects,
  createSites,
  createThemes,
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

async function fixture(start: StartingPoint = 'web-app-with-backend') {
  const ownerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, clientId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Sites test',
    })),
  );
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Publishing',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Launch', description: 'A launch page', start },
  );
  await db
    .insert(applicationGrants)
    .values({ applicationId: project.id, userId: clientId, role: 'viewer' });
  const executionId = crypto.randomUUID();

  return {
    project,
    ownerId,
    clientId,
    executionId,
    pages: createPages(db, ownerId),
    owner: createSites(db, ownerId, bucket, executionId, images),
    redirects: createRedirects(db, ownerId),
    clientRedirects: createRedirects(db, clientId),
    assets: createAssets(db, ownerId, images),
    client: createSites(db, clientId, bucket),
  };
}

function slug() {
  return `site-${crypto.randomUUID().slice(0, 8)}`;
}

async function body(key: string) {
  return (await bucket.get(key))?.text();
}

it('keeps the redirects of a site, for people who can design it', async () => {
  const { project, pages, redirects, clientRedirects } = await fixture();
  const { redirects: stranger } = await fixture();
  const { id } = project;

  await redirects.saveRedirect(id, id, { source: '/a', target: '/b' });
  await redirects.saveRedirect(id, id, { source: '/A/', target: '/c' });
  expect(await redirects.listRedirects(id, id)).toEqual([
    { source: '/a', target: '/c' },
  ]);

  // A page ends what would go around in a circle without it.
  const back = { source: '/c', target: '/a' };
  await expect(redirects.saveRedirect(id, id, back)).rejects.toMatchObject({
    details: { reason: 'loop' },
  });
  const page = await pages.createPage(id, id, 'A');
  await pages.savePage(id, id, page.id, 1, {
    name: 'A',
    slug: 'a',
    document: createPageDocument(),
  });
  await redirects.saveRedirect(id, id, back);

  for (const other of [clientRedirects, stranger]) {
    await expect(other.listRedirects(id, id)).rejects.toThrow();
    await expect(other.removeRedirect(id, id, '/a')).rejects.toThrow();
    await expect(
      other.saveRedirect(id, id, { source: '/x', target: '/y' }),
    ).rejects.toThrow();
  }

  await redirects.removeRedirect(id, id, '/a');
  expect(await redirects.listRedirects(id, id)).toEqual([back]);
});

it('publishes saved pages to the bucket and records the release', async () => {
  const { owner, pages, project, executionId } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About us');
  const home = createPageDocument();
  home.nodes.push({
    ...home.nodes[0]!,
    id: 'link',
    parentId: 'root',
    action: { type: 'navigate', pageId: about.id },
  });
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: home,
  });
  const site = slug();
  const published = await owner.publish(project.id, project.id, {
    siteSlug: site,
  });

  expect(published).toMatchObject({
    siteSlug: site,
    release: {
      number: 1,
      rendererVersion,
      documentVersion: pageDocumentVersion,
    },
  });
  const { id } = published.release;
  const index = await body(releaseKey(project.id, id, 'index.html'));
  expect(index).toContain('<title>Launch</title>');
  expect(index).toContain('href="/about-us/"');
  expect(
    await body(releaseKey(project.id, id, 'about-us/index.html')),
  ).toContain('<title>About us · Launch</title>');
  expect(await body(releaseKey(project.id, id, '404.html'))).toBeTruthy();
  expect(
    await db
      .select({ slug: projectPages.slug })
      .from(projectPages)
      .where(eq(projectPages.id, about.id)),
  ).toEqual([{ slug: 'about-us' }]);
  expect(
    await db
      .select({
        siteSlug: partTargets.siteSlug,
        liveReleaseId: partTargets.liveReleaseId,
      })
      .from(partTargets)
      .where(eq(partTargets.id, project.id)),
  ).toEqual([{ siteSlug: site, liveReleaseId: id }]);
  expect(
    await db
      .select({ executionId: auditEvents.executionId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'project.published'),
        ),
      ),
  ).toEqual([{ executionId }]);
});

it('publishes what plugins draw, and refuses to save what they refuse', async () => {
  const { owner, pages, project } = await fixture();

  const withBadge = (props: Record<string, string>) => {
    const home = createPageDocument();
    home.nodes.push({
      id: 'badge',
      parentId: 'root',
      type: 'plugin',
      plugin: { name: 'Badge', author: 'Texivora' },
      props,
      width: { mode: 'hug' },
      height: { mode: 'hug' },
    });

    return { name: 'Home', document: home };
  };

  const save = (revision: number, props: Record<string, string>) =>
    pages.savePage(
      project.id,
      project.id,
      project.id,
      revision,
      withBadge(props),
    );

  await expect(save(1, { text: 'New', look: 'huge' })).rejects.toThrow();
  await save(1, { text: 'New <b>', look: 'solid' });
  const { release } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
  });
  expect(
    await body(releaseKey(project.id, release.id, 'index.html')),
  ).toContain('New &lt;b&gt;</span>');
});

it('keeps pinned page slugs and numbers releases in order', async () => {
  const { owner, pages, project } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About');
  const site = slug();
  await owner.publish(project.id, project.id, { siteSlug: site });
  await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'Our story',
    document: about.document,
  });
  const second = await owner.publish(project.id, project.id, {});

  expect(second).toMatchObject({ siteSlug: site, release: { number: 2 } });
  expect(
    await body(releaseKey(project.id, second.release.id, 'about/index.html')),
  ).toContain('<title>Our story · Launch</title>');
  expect(await owner.listReleases(project.id, project.id)).toMatchObject({
    siteSlug: site,
    liveReleaseId: second.release.id,
    releases: [
      { number: 2, pageCount: 2, actorName: 'Sites test' },
      { number: 1, pageCount: 2, actorName: 'Sites test' },
    ],
  });
  expect(
    (await owner.listReleases(project.id, project.id)).releases[0]!.pages,
  ).toContainEqual({ pageId: about.id, revision: 2, slug: 'about' });
});

it('rejects taken, reserved and missing site addresses', async () => {
  const first = await fixture();
  const second = await fixture();
  const site = slug();
  await first.owner.publish(first.project.id, first.project.id, {
    siteSlug: site,
  });

  await expect(
    second.owner.publish(second.project.id, second.project.id, {
      siteSlug: site,
    }),
  ).rejects.toMatchObject({ code: 'site_slug_taken' });
  await expect(
    second.owner.publish(second.project.id, second.project.id, {
      siteSlug: 'www',
    }),
  ).rejects.toThrow();
  // Version addresses use `<slug>-v<number>`.
  await expect(
    second.owner.publish(second.project.id, second.project.id, {
      siteSlug: 'launch-v2',
    }),
  ).rejects.toThrow();
  await expect(
    second.owner.publish(second.project.id, second.project.id, {}),
  ).rejects.toThrow();
});

it('republishes a site whose address predates version addresses', async () => {
  const { owner, project } = await fixture();
  const legacy = `${slug()}-v2`;
  await db
    .update(partTargets)
    .set({ siteSlug: legacy })
    .where(eq(partTargets.id, project.id));

  expect(await owner.publish(project.id, project.id, {})).toMatchObject({
    siteSlug: legacy,
  });
  // Choosing such an address again is still refused.
  await expect(
    owner.publish(project.id, project.id, { siteSlug: `${slug()}-v3` }),
  ).rejects.toThrow();
});

it('limits publishing to owners of page projects', async () => {
  const { client, project } = await fixture();
  await expect(
    client.publish(project.id, project.id, { siteSlug: slug() }),
  ).rejects.toThrow();
  await expect(client.listReleases(project.id, project.id)).rejects.toThrow();

  const notes = await fixture('backend');
  await expect(
    notes.owner.publish(notes.project.id, notes.project.id, {
      siteSlug: slug(),
    }),
  ).rejects.toThrow();
});

it('unpublishes without removing releases', async () => {
  const { owner, project } = await fixture();
  await owner.publish(project.id, project.id, { siteSlug: slug() });
  await owner.unpublish(project.id, project.id);

  expect(await owner.listReleases(project.id, project.id)).toMatchObject({
    liveReleaseId: null,
    releases: [{ number: 1 }],
  });
});

it('reports a configuration error when the sites bucket is missing', async () => {
  const { ownerId, project } = await fixture();
  await expect(
    createSites(db, ownerId, undefined).publish(project.id, project.id, {
      siteSlug: slug(),
    }),
  ).rejects.toMatchObject({ _tag: 'ConfigurationError' });
  expect(
    await db
      .select({ liveReleaseId: partTargets.liveReleaseId })
      .from(partTargets)
      .where(eq(partTargets.id, project.id)),
  ).toEqual([{ liveReleaseId: null }]);
});

it('publishes edited page URLs and search details from saved revisions', async () => {
  const { owner, pages, project } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About us');
  const home = createPageDocument();
  home.nodes.push({
    ...home.nodes[0]!,
    id: 'link',
    parentId: 'root',
    action: { type: 'navigate', pageId: about.id },
  });
  home.settings = {
    seo: {
      title: 'Launch <today>',
      description: 'Everything about the launch',
    },
  };
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: home,
  });
  const saved = await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'About us',
    document: about.document,
    slug: 'team',
  });
  expect(saved).toMatchObject({ slug: 'team' });

  // Another page cannot take the same URL.
  const contact = await pages.createPage(project.id, project.id, 'Contact');
  await expect(
    pages.savePage(project.id, project.id, contact.id, 1, {
      name: 'Contact',
      document: contact.document,
      slug: 'team',
    }),
  ).rejects.toMatchObject({ code: 'page_slug_taken' });
  await expect(
    pages.savePage(project.id, project.id, contact.id, 1, {
      name: 'Contact',
      document: contact.document,
      slug: 'Not a slug',
    }),
  ).rejects.toThrow();

  const { release } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
  });
  const index = await body(releaseKey(project.id, release.id, 'index.html'));
  expect(index).toContain('<title>Launch &lt;today&gt;</title>');
  expect(index).toContain(
    '<meta name="description" content="Everything about the launch">',
  );
  expect(index).toContain('href="/team/"');
  const team = await body(
    releaseKey(project.id, release.id, 'team/index.html'),
  );
  expect(team).toContain('<title>About us · Launch</title>');
  expect(team).toContain('content="A launch page"');
  expect(
    await body(releaseKey(project.id, release.id, 'about-us/index.html')),
  ).toBeUndefined();

  // Omitting the details keeps them; an empty slug derives one again.
  const kept = await pages.savePage(project.id, project.id, about.id, 2, {
    name: 'About us',
    document: about.document,
  });
  expect(kept.slug).toBe('team');
  const cleared = await pages.savePage(project.id, project.id, about.id, 3, {
    name: 'About us',
    document: about.document,
    slug: '',
  });
  expect(cleared.slug).toBeNull();
});

it('publishes after a save only while auto publish is on and the site is live', async () => {
  const { owner, pages, project } = await fixture();
  const save = (revision: number) =>
    pages.savePage(project.id, project.id, project.id, revision, {
      name: 'Home',
      document: createPageDocument(),
    });

  // Nothing is live yet, so there is nothing to keep up to date.
  await owner.setAutoPublish(project.id, project.id, true);
  expect(await owner.publishAfterSave(project.id, project.id)).toBeNull();

  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  expect(await owner.listReleases(project.id, project.id)).toMatchObject({
    autoPublish: true,
  });
  await save(1);
  expect(await owner.publishAfterSave(project.id, project.id)).toEqual({
    published: true,
    releaseNumber: 2,
  });

  await owner.setAutoPublish(project.id, project.id, false);
  await save(2);
  expect(await owner.publishAfterSave(project.id, project.id)).toBeNull();
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.applicationId, project.id)),
  ).toEqual(
    expect.arrayContaining([
      { operation: 'project.auto_publish_enabled' },
      { operation: 'project.auto_publish_disabled' },
    ]),
  );

  // Unpublishing turns it off, so a later save cannot bring the site back.
  await owner.setAutoPublish(project.id, project.id, true);
  await owner.unpublish(project.id, project.id);
  expect(await owner.listReleases(project.id, project.id)).toMatchObject({
    autoPublish: false,
    liveReleaseId: null,
  });
  expect(await owner.publishAfterSave(project.id, project.id)).toBeNull();
});

it('never publishes autosaved edits by itself, from any save', async () => {
  const { ownerId, owner, pages, project } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About');
  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  const held = {
    published: false,
    message: expect.stringContaining('Autosaved changes'),
  };

  async function liveReleases() {
    const { total } = await owner.listReleases(project.id, project.id);

    return total;
  }

  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: {
      ...createPageDocument(),
      settings: { seo: { title: 'Unfinished' } },
    },
    autosave: true,
  });
  // Saving the theme, or another page by hand, publishes every page.
  expect(await owner.publishProjectAfterSave(project.id)).toMatchObject([held]);
  await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'About',
    document: createPageDocument(),
  });
  expect(await owner.publishAfterSave(project.id, project.id)).toMatchObject(
    held,
  );
  expect(await liveReleases()).toBe(1);

  // Publishing puts them live, and automatic publishing works again.
  const { release } = await owner.publish(project.id, project.id, {});
  expect(
    await body(releaseKey(project.id, release.id, 'index.html')),
  ).toContain('Unfinished');
  expect(await owner.publishAfterSave(project.id, project.id)).toMatchObject({
    published: true,
  });

  // So does saving the page by hand.
  const edit = { name: 'Home', document: createPageDocument() };
  await pages.savePage(project.id, project.id, project.id, 2, {
    ...edit,
    autosave: true,
  });
  await pages.savePage(project.id, project.id, project.id, 3, edit);
  expect(await owner.publishAfterSave(project.id, project.id)).toMatchObject({
    published: true,
  });

  // Components are saved together, so one saved by hand does not settle
  // another's autosaved design.
  const components = createComponents(db, ownerId);
  const document = {
    version: 1 as const,
    components: [
      {
        id: crypto.randomUUID(),
        name: 'Card',
        scope: { apps: [project.id] },
        design: createPageDocument(),
        props: [],
      },
    ],
  };
  await components.saveComponents(project.id, 0, document, true);
  await components.saveComponents(project.id, 1, document);
  expect(await owner.publishAfterSave(project.id, project.id)).toMatchObject(
    held,
  );
  await owner.publish(project.id, project.id, {});
  expect(await owner.publishAfterSave(project.id, project.id)).toMatchObject({
    published: true,
  });
});

it('publishes again from the latest pages when an autosave lands while uploading', async () => {
  const { ownerId, owner, pages, project } = await fixture();
  const edit = { name: 'Home', document: createPageDocument(), autosave: true };
  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  await pages.savePage(project.id, project.id, project.id, 1, edit);
  let revision = 2;

  function racing() {
    let landed = false;

    return {
      get: bucket.get.bind(bucket),
      list: bucket.list.bind(bucket),
      put: async (...args: Parameters<R2Bucket['put']>) => {
        if (!landed) {
          landed = true;
          await pages.savePage(
            project.id,
            project.id,
            project.id,
            revision,
            edit,
          );
          revision += 1;
        }

        return bucket.put(...args);
      },
    } as unknown as R2Bucket;
  }

  // The autosave replaced the revision the release was built from.
  const { release } = await createSites(db, ownerId, racing()).publish(
    project.id,
    project.id,
    {},
  );
  const [record] = await db
    .select({ pages: projectReleases.pages })
    .from(projectReleases)
    .where(eq(projectReleases.id, release.id));
  expect(JSON.parse(record!.pages)).toMatchObject([
    { pageId: project.id, revision: 3 },
  ]);

  // An automatic release gives way to it instead.
  expect(
    await createSites(db, ownerId, racing()).publishAfterSave(
      project.id,
      project.id,
    ),
  ).toMatchObject({ published: false });
});

it('reports a failed automatic publish without failing', async () => {
  const { ownerId, owner, project } = await fixture();
  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });

  expect(
    await createSites(db, ownerId, undefined).publishAfterSave(
      project.id,
      project.id,
    ),
  ).toEqual({
    published: false,
    message: 'The site could not be published.',
  });
});

it('limits auto publish changes to project owners', async () => {
  const { client, project } = await fixture();
  await expect(
    client.setAutoPublish(project.id, project.id, true),
  ).rejects.toThrow();
});

it('exports any release of the project as a zip matching its stored files', async () => {
  const { owner, pages, project } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About');
  await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'About',
    document: about.document,
  });
  const siteSlug = slug();
  const { release: first } = await owner.publish(project.id, project.id, {
    siteSlug,
  });
  const { release: second } = await owner.publish(project.id, project.id, {});
  await owner.unpublish(project.id, project.id);

  // Older and unpublished releases export too.
  for (const release of [first, second]) {
    const { filename, bytes } = await owner.exportRelease(
      project.id,
      project.id,
      release.id,
    );
    expect(filename).toBe(`${siteSlug}-release-${release.number}.zip`);
    const files = unzipSync(bytes);
    const prefix = releaseKey(project.id, release.id, '');
    const stored = (await bucket.list({ prefix })).objects.map(
      (object) => object.key,
    );
    expect(Object.keys(files).sort()).toEqual(
      ['README.md', ...stored.map((key) => key.slice(prefix.length))].sort(),
    );
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining(['index.html', 'about/index.html', '404.html']),
    );

    for (const key of stored) {
      const object = await bucket.get(key);
      expect(files[key.slice(prefix.length)]).toEqual(
        new Uint8Array(await object!.arrayBuffer()),
      );
    }

    expect(strFromU8(files['README.md']!)).toContain(
      `# Launch, release #${release.number}`,
    );
  }
});

it('limits release exports to owners and to releases of the project', async () => {
  const { client, owner, project } = await fixture();
  const { release } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
  });
  await expect(
    client.exportRelease(project.id, project.id, release.id),
  ).rejects.toThrow();

  const other = await fixture();
  await expect(
    other.owner.exportRelease(other.project.id, other.project.id, release.id),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await expect(
    owner.exportRelease(project.id, project.id, crypto.randomUUID()),
  ).rejects.toMatchObject({ code: 'access_denied' });
});

it('rolls back to an earlier release, turning auto publish off, with an audit record', async () => {
  const { owner, client, project } = await fixture();
  const first = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  await owner.publish(project.id, project.id, {});
  await owner.publish(project.id, project.id, {});

  expect(await owner.listReleases(project.id, project.id, 2)).toMatchObject({
    total: 3,
    live: { number: 3 },
    releases: [{ number: 3 }, { number: 2 }],
  });
  expect(
    await owner.restoreRelease(project.id, project.id, first.release.id),
  ).toMatchObject({ liveReleaseId: first.release.id, releaseNumber: 1 });
  // The live release is reported even when it is older than those listed.
  expect(await owner.listReleases(project.id, project.id, 2)).toMatchObject({
    liveReleaseId: first.release.id,
    autoPublish: false,
    live: { number: 1 },
    releases: [{ number: 3 }, { number: 2 }],
  });
  expect(await owner.publishAfterSave(project.id, project.id)).toBeNull();
  await expect(
    client.restoreRelease(project.id, project.id, first.release.id),
  ).rejects.toThrow();

  const other = await fixture();
  await other.owner.publish(other.project.id, other.project.id, {
    siteSlug: slug(),
  });
  await expect(
    other.owner.restoreRelease(
      other.project.id,
      other.project.id,
      first.release.id,
    ),
  ).rejects.toThrow();
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.applicationId, project.id)),
  ).toEqual(
    expect.arrayContaining([{ operation: 'project.release_restored' }]),
  );
});

it("reads a release's published files for preview, only for its owners", async () => {
  const { owner, client, project } = await fixture();
  const { release } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
  });
  const read = await owner.readRelease(project.id, project.id, release.id);

  expect(read.number).toBe(1);
  expect(read.files.map((file) => file.path)).toEqual(
    expect.arrayContaining(['index.html', '404.html']),
  );
  expect(read.files.find((file) => file.path === 'index.html')?.body).toContain(
    '<!doctype html>',
  );
  await expect(
    client.readRelease(project.id, project.id, release.id),
  ).rejects.toThrow();
  const image = `${crypto.randomUUID()}.png`;
  await expect(
    client.readReleaseFile(project.id, project.id, release.id, image),
  ).rejects.toThrow();

  const other = await fixture();
  await expect(
    other.owner.readRelease(other.project.id, other.project.id, release.id),
  ).rejects.toThrow();
  await expect(
    other.owner.readReleaseFile(
      other.project.id,
      other.project.id,
      release.id,
      image,
    ),
  ).rejects.toThrow();
});

it('lets a rollback win over an automatic publish that was already uploading', async () => {
  const { ownerId, owner, project } = await fixture();
  const { release: first } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  await owner.publish(project.id, project.id, {});
  let rolledBack = false;
  // The rollback lands while the automatic publish uploads its files.
  const racing = {
    get: bucket.get.bind(bucket),
    list: bucket.list.bind(bucket),
    put: async (...args: Parameters<R2Bucket['put']>) => {
      if (!rolledBack) {
        rolledBack = true;
        await owner.restoreRelease(project.id, project.id, first.id);
      }

      return bucket.put(...args);
    },
  } as unknown as R2Bucket;

  expect(
    await createSites(db, ownerId, racing).publishAfterSave(
      project.id,
      project.id,
    ),
  ).toBeNull();
  expect(await owner.listReleases(project.id, project.id)).toMatchObject({
    liveReleaseId: first.id,
    autoPublish: false,
  });
});

it('publishes again when a newer release went live while uploading', async () => {
  const { ownerId, owner, project } = await fixture();
  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  let isNewer = false;
  // It may have what this one read too early, such as a font.
  const racing = {
    get: bucket.get.bind(bucket),
    list: bucket.list.bind(bucket),
    put: async (...args: Parameters<R2Bucket['put']>) => {
      if (!isNewer) {
        isNewer = true;
        await owner.publish(project.id, project.id, {});
      }

      return bucket.put(...args);
    },
  } as unknown as R2Bucket;
  const automatic = await createSites(db, ownerId, racing).publishAfterSave(
    project.id,
    project.id,
  );
  const { liveReleaseId, releases } = await owner.listReleases(
    project.id,
    project.id,
  );

  expect(automatic).toEqual({ published: true, releaseNumber: 3 });
  expect(releases[0]).toMatchObject({ id: liveReleaseId, number: 3 });
});

it('gives Home to another page without keeping two addresses for it', async () => {
  const { owner, pages, project } = await fixture();
  const about = await pages.createPage(project.id, project.id, 'About');
  await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'About',
    document: about.document,
  });
  await owner.publish(project.id, project.id, { siteSlug: slug() });
  await pages.deletePage(project.id, project.id, project.id, 1);
  const { release } = await owner.publish(project.id, project.id, {});

  expect(
    (await owner.listReleases(project.id, project.id)).releases[0]!.pages,
  ).toEqual([{ pageId: about.id, revision: 2, slug: '' }]);
  expect(
    await db
      .select({ slug: projectPages.slug })
      .from(projectPages)
      .where(eq(projectPages.id, about.id)),
  ).toEqual([{ slug: null }]);
  expect(
    await body(releaseKey(project.id, release.id, 'index.html')),
  ).toBeDefined();
  expect(
    await body(releaseKey(project.id, release.id, 'about/index.html')),
  ).toBeUndefined();
});

it('takes a published site down when its Web app is archived', async () => {
  const { ownerId, owner, project } = await fixture();
  await owner.publish(project.id, project.id, {
    siteSlug: slug(),
    autoPublish: true,
  });
  await createProjects(db, ownerId).archivePart(project.id, project.id, 1);

  const [row] = await db
    .select({
      liveReleaseId: partTargets.liveReleaseId,
      autoPublish: partTargets.autoPublish,
    })
    .from(partTargets)
    .where(eq(partTargets.id, project.id));
  expect(row).toEqual({ liveReleaseId: null, autoPublish: false });
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.applicationId, project.id)),
  ).toContainEqual({ operation: 'project.unpublished' });
});

it('records no unpublish when an archived Web app was never published', async () => {
  const { ownerId, project } = await fixture();
  await createProjects(db, ownerId).archivePart(project.id, project.id, 1);

  const operations = await db
    .select({ operation: auditEvents.operation })
    .from(auditEvents)
    .where(eq(auditEvents.applicationId, project.id));
  expect(operations).toContainEqual({ operation: 'part.archived' });
  expect(operations).not.toContainEqual({ operation: 'project.unpublished' });
});

// A 2×1 PNG.
const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);

function withImage(assetId: string): PageDocument {
  const document = createPageDocument();
  document.nodes.push({
    id: 'photo',
    parentId: 'root',
    type: 'image',
    assetId,
    alt: 'The team',
    fit: 'cover',
    width: { mode: 'fixed', value: 300 },
    height: { mode: 'fixed', value: 150 },
  });

  return document;
}

it('publishes what a plugin says about a site, with the images of that', async () => {
  const { project, owner, ownerId, assets } = await fixture();
  const other = await fixture();
  const { id } = project;
  const image = await assets.uploadAsset(id, {
    name: 'Mark',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  const theirs = await other.assets.uploadAsset(other.project.id, {
    name: 'Theirs',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  const details = {
    title: 'Launch <now>',
    description: '',
    icon: image.id,
    image: image.id,
    isListed: false,
  };

  function save(projectId: string, appId: string, changes = {}) {
    return createPluginServers(db, ownerId).run(projectId, seoServer.id, {
      kind: 'action',
      name: 'saveSite',
      input: { appId, details: { ...details, ...changes } },
    });
  }

  async function home(releaseId: string) {
    return (await body(releaseKey(id, releaseId, 'index.html'))) ?? '';
  }

  const plain = await owner.publish(id, id, { siteSlug: slug() });
  const path = `/_site/images/${image.id}.png`;
  expect(await home(plain.release.id)).not.toContain('og:');
  expect((await owner.listReleases(id, id, 1)).headChanged).toBe(false);

  await save(id, id);
  expect((await owner.listReleases(id, id, 1)).headChanged).toBe(true);
  const { release } = await owner.publish(id, id, {});
  const html = await home(release.id);

  expect(html).toContain('<title>Launch &lt;now&gt;</title>');
  // What nobody chose stays as the project has it.
  expect(html).toContain('<meta name="description" content="A launch page">');
  expect(html).toContain(`<link rel="icon" type="image/png" href="${path}">`);
  expect(html).toContain(`<meta property="og:image" content="${path}">`);
  expect(html).toContain('<meta name="robots" content="noindex">');
  expect(await bucket.head(releaseKey(id, release.id, path.slice(1)))).not.toBe(
    null,
  );
  expect((await owner.listReleases(id, id, 1)).headChanged).toBe(false);
  await expect(assets.deleteAsset(id, image.id)).rejects.toMatchObject({
    code: 'site_image_in_use',
    details: { plugin: 'SEO' },
  });

  // Neither a site nor an image of another project can be reached.
  await expect(save(other.project.id, other.project.id)).rejects.toThrow();
  await expect(save(id, other.project.id)).rejects.toThrow();
  await save(id, id, { icon: theirs.id, image: null, isListed: true });
  const without = await owner.publish(id, id, {});
  expect(await home(without.release.id)).not.toMatch(/rel="icon"|robots|og:/);
  await assets.deleteAsset(id, image.id);
});

it('shows what someone chose for one page, in place of what its site shows', async () => {
  const { ownerId, owner, assets, pages, project } = await fixture();
  const other = await fixture();
  const { id } = project;
  const images = await Promise.all(
    [
      { library: assets, projectId: id },
      { library: assets, projectId: id },
      { library: other.assets, projectId: other.project.id },
    ].map(({ library, projectId }, index) =>
      library.uploadAsset(projectId, {
        name: `Image ${index}`,
        bytes: png,
        contentType: 'image/png',
        width: 2,
        height: 1,
      }),
    ),
  );
  const [ofSite, ofPage, theirs] = images.map((image) => image.id) as [
    string,
    string,
    string,
  ];
  await createPluginServers(db, ownerId).run(id, seoServer.id, {
    kind: 'action',
    name: 'saveSite',
    input: {
      appId: id,
      details: {
        title: '',
        description: '',
        icon: null,
        image: ofSite,
        isListed: true,
      },
    },
  });
  await pages.createPage(id, id, 'About');
  const save = (revision: number, settings: PageDocument['settings']) =>
    pages.savePage(id, id, id, revision, {
      name: 'Home',
      document: { ...createPageDocument(), settings },
    });

  async function sharedImage(path: string) {
    const { release } = await owner.publish(id, id, {});
    const html = (await body(releaseKey(id, release.id, path))) ?? '';

    return html.match(/og:image" content="([^"]*)"/)?.[1];
  }

  // Empty values are the same as none, and nobody can add any to a plugin
  // that is not there.
  const saved = await save(1, {
    seo: { title: '', image: ofPage },
    missing: { note: 'Hello' },
  });
  expect(saved.document.settings).toEqual({ seo: { image: ofPage } });
  await expect(save(2, { seo: { color: 'red' } })).rejects.toThrow();

  await owner.publish(id, id, { siteSlug: slug() });
  expect(await sharedImage('index.html')).toBe(`/_site/images/${ofPage}.png`);
  expect(await sharedImage('about/index.html')).toBe(
    `/_site/images/${ofSite}.png`,
  );
  await expect(assets.deleteAsset(id, ofPage)).rejects.toMatchObject({
    code: 'asset_in_use',
    details: { places: ['Home'] },
  });

  // An image of another project is left out, as if none was chosen.
  await save(2, { seo: { image: theirs } });
  expect(await sharedImage('index.html')).toBe(`/_site/images/${ofSite}.png`);
  await assets.deleteAsset(id, ofPage);
});

it('keeps an image that a page shows only through a copy of a component', async () => {
  const { ownerId, assets, pages, project } = await fixture();
  const image = await assets.uploadAsset(project.id, {
    name: 'Team',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  const made = makeComponent(withImage(image.id), 'photo', {
    id: crypto.randomUUID(),
    name: 'Photo',
    partId: project.id,
  });

  if (!made) {
    throw new Error('The image can become a component.');
  }

  await createComponents(db, ownerId).saveComponents(project.id, 0, {
    version: 1,
    components: [made.component],
  });
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: made.page,
  });

  expect(made.page.nodes.some((node) => node.type === 'image')).toBe(false);
  await expect(assets.deleteAsset(project.id, image.id)).rejects.toMatchObject({
    code: 'asset_in_use',
    details: { places: ['Home', 'Photo (component)'] },
  });
});

it('publishes a copy of each image the pages show, which outlives the library', async () => {
  const { owner, ownerId, assets, pages, project } = await fixture();
  const library = createAssets(db, ownerId, images, undefined, bucket);
  const image = await assets.uploadAsset(project.id, {
    name: 'Team',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  // An image no page shows stays out of the release.
  await assets.uploadAsset(project.id, {
    name: 'Unused',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: withImage(image.id),
  });
  const { release } = await owner.publish(project.id, project.id, {
    siteSlug: slug(),
  });
  const path = `_site/images/${image.id}.png`;
  const copy = await bucket.get(releaseKey(project.id, release.id, path));

  expect(copy?.httpMetadata?.contentType).toBe('image/png');
  expect(new Uint8Array(await copy!.arrayBuffer())).toEqual(png);
  expect(
    await body(releaseKey(project.id, release.id, 'index.html')),
  ).toContain(`<img class="i1" src="/${path}" alt="The team"`);
  expect(
    (
      await bucket.list({
        prefix: releaseKey(project.id, release.id, '_site/images/'),
      })
    ).objects,
  ).toHaveLength(1);
  expect(release.size).toBeGreaterThan(png.byteLength);

  // The library keeps an image a saved page shows.
  await expect(assets.deleteAsset(project.id, image.id)).rejects.toMatchObject({
    code: 'asset_in_use',
    details: { places: ['Home'] },
  });
  // The library names the pages that show each image.
  const usesByName = async () =>
    Object.fromEntries(
      (await library.listAssets(project.id)).map((asset) => [
        asset.name,
        asset.uses,
      ]),
    );
  expect(await usesByName()).toEqual({
    Team: [
      expect.objectContaining({
        kind: 'page',
        page: 'Home',
        partId: project.id,
        pageId: expect.any(String),
        archived: false,
      }),
    ],
    Unused: [],
  });

  // Once no page shows it, only the live site does. It can go, and the release
  // keeps its copy.
  await pages.savePage(project.id, project.id, project.id, 2, {
    name: 'Home',
    document: createPageDocument(),
  });
  expect(await usesByName()).toEqual({
    Team: [{ kind: 'release', partId: project.id, app: expect.any(String) }],
    Unused: [],
  });
  // Without an answer about the site, nothing says that it is not used.
  expect(
    (await assets.listAssets(project.id)).map(({ uses, isFullyChecked }) => [
      uses,
      isFullyChecked,
    ]),
  ).toEqual([
    [[], false],
    [[], false],
  ]);
  await assets.deleteAsset(project.id, image.id);
  expect(
    await bucket.head(releaseKey(project.id, release.id, path)),
  ).not.toBeNull();
  // Its preview reads the release's copy, for the project's owners only.
  const read = await owner.readReleaseFile(
    project.id,
    project.id,
    release.id,
    `${image.id}.png`,
  );
  expect(new Uint8Array(await read!.arrayBuffer())).toEqual(png);
  expect(
    await owner.readReleaseFile(
      project.id,
      project.id,
      release.id,
      `${crypto.randomUUID()}.png`,
    ),
  ).toBeNull();
});

it('names the pages showing an image the library no longer has', async () => {
  const { owner, pages, project } = await fixture();
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: withImage(crypto.randomUUID()),
  });

  await expect(
    owner.publish(project.id, project.id, { siteSlug: slug() }),
  ).rejects.toMatchObject({
    code: 'image_missing',
    details: { pages: ['Home'] },
  });
});

it("never publishes another project's image", async () => {
  const first = await fixture();
  const second = await fixture();
  const image = await first.assets.uploadAsset(first.project.id, {
    name: 'Private',
    bytes: png,
    contentType: 'image/png',
    width: 2,
    height: 1,
  });
  await second.pages.savePage(
    second.project.id,
    second.project.id,
    second.project.id,
    1,
    { name: 'Home', document: withImage(image.id) },
  );

  await expect(
    second.owner.publish(second.project.id, second.project.id, {
      siteSlug: slug(),
    }),
  ).rejects.toMatchObject({ code: 'image_missing' });
});

it('lets a designer publish at the address a site has, but only the owner moves it', async () => {
  const { project, owner } = await fixture();
  const designerId = crypto.randomUUID();
  await db.insert(user).values({
    id: designerId,
    email: `${designerId}@example.test`,
    name: 'Designer',
  });
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: designerId,
    role: 'designer',
  });
  const designer = createSites(db, designerId, bucket);
  const site = slug();

  // The first publish chooses the address.
  await designer.publish(project.id, project.id, { siteSlug: site });
  await designer.publish(project.id, project.id, {});
  await designer.publish(project.id, project.id, { siteSlug: site });
  await expect(
    designer.publish(project.id, project.id, { siteSlug: slug() }),
  ).rejects.toMatchObject({ code: 'access_denied' });

  await expect(
    designer.changeAddress(project.id, project.id, slug()),
  ).rejects.toMatchObject({ code: 'access_denied' });

  const moved = slug();
  expect(
    await owner.changeAddress(project.id, project.id, moved),
  ).toMatchObject({ siteSlug: moved });
  expect(await designer.publish(project.id, project.id, {})).toMatchObject({
    siteSlug: moved,
  });
});

it('keeps the addresses a site had for that site', async () => {
  const first = await fixture();
  const second = await fixture();
  const move = ({ owner, project }: typeof first, to: string) =>
    owner.changeAddress(project.id, project.id, to);
  const former = async () =>
    (
      await db
        .select({ slug: formerSiteSlugs.slug })
        .from(formerSiteSlugs)
        .where(eq(formerSiteSlugs.targetId, first.project.id))
        .orderBy(asc(formerSiteSlugs.slug))
    ).map(({ slug: had }) => had);
  const [old, now, other] = [slug(), slug(), slug()];

  // The first publish chooses the first one.
  await expect(move(first, now)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await first.owner.publish(first.project.id, first.project.id, {
    siteSlug: old,
  });
  await second.owner.publish(second.project.id, second.project.id, {
    siteSlug: other,
  });

  await expect(move(first, other)).rejects.toMatchObject({
    code: 'site_slug_taken',
  });
  await expect(move(first, 'www')).rejects.toThrow();
  await expect(
    second.owner.changeAddress(first.project.id, first.project.id, slug()),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await move(first, now);
  expect(await former()).toEqual([old]);

  // Nobody else gets the old one, whether they move or publish there.
  await expect(move(second, old)).rejects.toMatchObject({
    code: 'site_slug_taken',
  });
  const third = await fixture();
  await expect(
    third.owner.publish(third.project.id, third.project.id, { siteSlug: old }),
  ).rejects.toMatchObject({ code: 'site_slug_taken' });

  // The site itself can go back to it.
  await move(first, old);
  expect(await former()).toEqual([now]);

  // Only the last ten stay its own.
  for (let count = 0; count < 10; count += 1) {
    await move(first, slug());
  }

  expect(await former()).toHaveLength(10);
  expect(await former()).not.toContain(now);
  await move(second, now);
});

/** Answers as the font catalog does, with files that say what they are. */
function fontCatalog(url: string) {
  const { pathname } = new URL(url);
  const lora = {
    id: 'lora',
    family: 'Lora',
    subsets: ['cyrillic', 'latin'],
    weights: [400, 700],
    styles: ['normal', 'italic'],
    defSubset: 'latin',
    variable: true,
    category: 'serif',
    license: 'OFL-1.1',
    npmVersion: '6.0.1',
    unicodeRange: { latin: 'U+0000-00FF', cyrillic: 'U+0400-045F' },
    // Its italic has fewer languages.
    variants: {
      400: { normal: { latin: {}, cyrillic: {} }, italic: { latin: {} } },
    },
  };

  switch (pathname) {
    case '/v1/fonts':
      // One that a site may not use, and one from a later catalog.
      return Response.json([
        lora,
        { ...lora, id: 'paid', family: 'Paid', license: 'Other' },
        // It would need too many files.
        { ...lora, id: 'large', family: 'Large', subsets: ['japanese'] },
        { id: 'new' },
      ]);
    case '/v1/fonts/lora':
      return Response.json(lora);
    case '/v1/variable/lora':
      return Response.json({ axes: { wght: { min: '400', max: '700' } } });
    case '/npm/@fontsource-variable/lora@6.0.1/LICENSE':
      return new Response('Copyright The Lora Authors');
    default:
      return new Response(`wOF2 ${pathname}`);
  }
}

it('publishes the fonts that text uses, also once they are removed', async () => {
  const { project, owner, ownerId, clientId, pages } = await fixture();
  const stranger = await fixture();
  const { id } = project;
  const plugins = createPluginServers(
    db,
    ownerId,
    undefined,
    undefined,
    images,
  );
  const run = (kind: 'query' | 'action', name: string, input?: unknown) =>
    plugins.run(id, fontsServer.id, { kind, name, input });
  const fetched = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url) => fontCatalog(String(url)));

  expect(await run('query', 'find', { search: 'a' })).toMatchObject([
    { id: 'lora', name: 'Lora', license: 'Open Font License' },
  ]);
  await run('action', 'add', { id: 'lora' });
  fetched.mockRestore();
  await run('action', 'upload', {
    name: 'Acme Sans',
    fallback: 'sans-serif',
    weight: '400',
    isItalic: false,
    content: btoa('wOF2 own'),
  });
  await expect(
    run('action', 'upload', {
      name: 'Acme Sans',
      fallback: 'sans-serif',
      weight: '700',
      isItalic: false,
      content: btoa('<html>'),
    }),
  ).rejects.toThrow();

  const fonts = createFonts(db, ownerId, images);
  const lora = (await fonts.listFonts(id)).find(({ name }) => name === 'Lora')!;
  expect(lora).toMatchObject({
    family: 'Lora, serif',
    faces: [
      { weight: '400 700', characters: 'U+0000-00FF' },
      { weight: '400 700', characters: 'U+0400-045F' },
      { weight: '400 700', characters: 'U+0000-00FF', style: 'italic' },
    ],
  });

  // Another app can use this text style. This one doesn't, so its font stays
  // private.
  const themes = createThemes(db, ownerId);
  const { theme, revision } = await themes.getTheme(id);
  const heading = theme.textStyles.find(({ role }) => role === 'heading1')!;
  await themes.saveTheme(id, revision, {
    ...theme,
    textStyles: theme.textStyles.map((style) =>
      style.id === heading.id
        ? { ...style, fontFamily: 'Acme Sans, sans-serif' }
        : style,
    ),
  });

  const home = createPageDocument();
  home.nodes.push({
    id: 'title',
    parentId: 'root',
    type: 'text',
    variant: 'heading',
    text: 'Hello',
    width: { mode: 'hug' },
    height: { mode: 'hug' },
    appearance: { fontFamily: lora.family },
  });
  await pages.savePage(id, id, id, 1, { name: 'Home', document: home });
  const [added] = z
    .array(z.object({ id: z.string() }))
    .parse(await run('query', 'added'))
    .slice(-1);
  await run('action', 'remove', added);
  const { release } = await owner.publish(id, id, { siteSlug: slug() });
  const [face] = lora.faces;
  const file = `_site/fonts/fonts.${face!.file}.woff2`;

  expect(await run('query', 'added')).toMatchObject([{ name: 'Acme Sans' }]);
  expect(await body(releaseKey(id, release.id, file))).toBe(
    'wOF2 /fontsource/fonts/lora:vf@6.0.1/latin-wght-normal.woff2',
  );
  const styles = await body(releaseKey(id, release.id, '_site/_theme.css'));
  expect(styles).toContain(
    `@font-face{font-family:"Lora";font-style:normal;font-weight:400 700;font-display:swap;src:url("/${file}")`,
  );
  expect(styles).not.toContain('Acme Sans');
  expect(
    await body(releaseKey(id, release.id, '_site/font-licenses.txt')),
  ).toContain('Copyright The Lora Authors');

  // A client sees the project, so also its fonts. Nobody else does.
  const key = { plugin: 'fonts', file: face!.file };
  const forClient = createFonts(db, clientId, images);
  expect(await forClient.readFont(id, key)).not.toBeNull();
  const forStranger = createFonts(db, stranger.ownerId, images);
  await expect(forStranger.readFont(id, key)).rejects.toMatchObject({
    code: 'access_denied',
  });
  expect(await forStranger.readFont(stranger.project.id, key)).toBeNull();

  // Other files for a font of the site are something to publish.
  function upload(name: string, weight: string) {
    return run('action', 'upload', {
      name,
      fallback: 'sans-serif',
      weight,
      isItalic: false,
      content: btoa(`wOF2 ${name} ${weight}`),
    });
  }

  async function publishAfterChange() {
    const { fontsChanged } = await owner.listReleases(id, id, 1);
    const published = await owner.publishProjectAfterSave(id, {
      ifPluginsChanged: true,
    });

    return { fontsChanged, published: published.length };
  }

  home.nodes.at(-1)!.appearance = { textStyle: { token: heading.id } };
  await pages.savePage(id, id, id, 2, { name: 'Home', document: home });
  await owner.publish(id, id, { autoPublish: true });
  expect(await publishAfterChange()).toEqual({
    fontsChanged: false,
    published: 0,
  });
  await upload('Other Sans', '400');
  expect(await publishAfterChange()).toEqual({
    fontsChanged: false,
    published: 0,
  });
  await upload('Acme Sans', '700');
  expect(await publishAfterChange()).toEqual({
    fontsChanged: true,
    published: 1,
  });
  expect((await owner.listReleases(id, id, 1)).fontsChanged).toBe(false);
});
