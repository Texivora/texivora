import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  partTargets,
  projectPages,
  user,
} from '@texivora/database/schema';
import {
  createPageDocument,
  releaseKey,
  type StartingPoint,
} from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import {
  createManagement,
  createPages,
  createProjects,
  createSites,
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
    .values({ applicationId: project.id, userId: clientId, role: 'client' });
  const executionId = crypto.randomUUID();

  return {
    project,
    ownerId,
    executionId,
    pages: createPages(db, ownerId),
    owner: createSites(db, ownerId, bucket, executionId),
    client: createSites(db, clientId, bucket),
  };
}

function slug() {
  return `site-${crypto.randomUUID().slice(0, 8)}`;
}

async function body(key: string) {
  return (await bucket.get(key))?.text();
}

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
    release: { number: 1, rendererVersion: 10, documentVersion: 7 },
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
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: home,
    title: 'Launch <today>',
    description: 'Everything about the launch',
  });
  const saved = await pages.savePage(project.id, project.id, about.id, 1, {
    name: 'About us',
    document: about.document,
    slug: 'team',
  });
  expect(saved).toMatchObject({ slug: 'team', title: '', description: '' });
  expect(await pages.getPage(project.id, project.id, project.id)).toMatchObject(
    {
      title: 'Launch <today>',
      description: 'Everything about the launch',
    },
  );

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

  const other = await fixture();
  await expect(
    other.owner.readRelease(other.project.id, other.project.id, release.id),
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
