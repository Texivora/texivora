import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  siteDomains,
  user,
} from '@texivora/database/schema';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  afterAll,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import { createDomains, createManagement, createProjects } from './helpers';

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

/** The TXT records each resolver has, by name. `null` is a resolver down. */
let dns: Record<
  'cloudflare-dns.com' | 'dns.google',
  Record<string, string[]> | null
>;

/** Whether the resolvers' replies are missing a part. */
let cutShort = false;

function publish(record: { name: string; value: string }) {
  for (const records of Object.values(dns)) {
    if (records) {
      records[record.name] = [...(records[record.name] ?? []), record.value];
    }
  }
}

/** Stands in for both resolvers; Cloudflare quotes what it returns. */
async function resolve(address: string) {
  const url = new URL(address);
  const resolver = url.hostname as keyof typeof dns;
  const name = url.searchParams.get('name')!;
  const records = dns[resolver];

  if (!records) {
    return Response.json({ Status: 2 });
  }

  if (cutShort) {
    return Response.json({ Status: 0, TC: true });
  }

  const quoted = resolver === 'cloudflare-dns.com';

  return Response.json({
    Status: records[name] ? 0 : 3,
    Answer: records[name]?.map((text) => ({
      name: quoted ? name : `${name}.`,
      type: 16,
      data: quoted ? `"${text.slice(0, 5)}" "${text.slice(5)}"` : text,
    })),
  });
}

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
beforeEach(() => {
  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  cutShort = false;
  vi.stubGlobal('fetch', resolve);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await runtime.dispose();
});

async function fixture() {
  const ownerId = crypto.randomUUID();
  const designerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, designerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Domains test',
    })),
  );
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Domains',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Site', description: '', start: 'web-app-with-backend' },
  );
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: designerId,
    role: 'designer',
  });

  return {
    ownerId,
    project,
    workspace,
    owner: createDomains(db, ownerId),
    designer: createDomains(db, designerId),
  };
}

/** What a project's history says about its domains. */
async function domainEvents(projectId: string) {
  const events = await db
    .select({ operation: auditEvents.operation })
    .from(auditEvents)
    .where(eq(auditEvents.applicationId, projectId));

  return events
    .map(({ operation }) => operation)
    .filter((operation) => operation.startsWith('site_domain.'));
}

/** A domain of its own for each test, as they share one database. */
function freshDomain() {
  return `www.${crypto.randomUUID()}.com`;
}

it('gives a domain to the site whose own code is in its DNS', async () => {
  const { owner, project } = await fixture();
  const domain = freshDomain();
  const claim = await owner.addDomain(
    project.id,
    project.id,
    ` ${domain.toUpperCase()} `,
  );

  expect(claim).toMatchObject({ domain, status: 'unproven' });
  expect(claim.record.name).toBe(`_texivora.${domain.slice(4)}`);
  expect(await owner.addDomain(project.id, project.id, domain)).toEqual(claim);

  // Adding one twice at once gives both the same claim.
  const other = freshDomain();
  const [one, two] = await Promise.all(
    [other, other].map((name) => owner.addDomain(project.id, project.id, name)),
  );
  expect(one).toEqual(two);
  await owner.removeDomain(project.id, one!.id);

  expect(await owner.checkDomain(project.id, claim.id)).toMatchObject({
    status: 'unproven',
    proof: 'missing',
  });

  // Another project's code in the same place proves nothing for this one.
  publish({ ...claim.record, value: 'texivora-verify=someone-else' });
  expect(await owner.checkDomain(project.id, claim.id)).toMatchObject({
    status: 'unproven',
    proof: 'missing',
  });

  publish(claim.record);
  expect(await owner.checkDomain(project.id, claim.id)).toMatchObject({
    status: 'connecting',
    proof: 'found',
  });
  expect(await owner.listDomains(project.id, project.id)).toMatchObject([
    { id: claim.id, status: 'connecting' },
  ]);
});

it('needs both resolvers, and takes silence for neither answer', async () => {
  const { owner, project } = await fixture();
  const claim = await owner.addDomain(project.id, project.id, freshDomain());

  publish(claim.record);

  for (const other of [{}, null]) {
    dns['dns.google'] = other;
    expect(await owner.checkDomain(project.id, claim.id)).toMatchObject({
      status: 'unproven',
      proof: 'unknown',
    });
  }

  dns['dns.google'] = {};
  cutShort = true;
  expect(await owner.checkDomain(project.id, claim.id)).toMatchObject({
    proof: 'unknown',
  });
});

it('moves a domain only once the code of the site that has it is gone', async () => {
  const [first, second] = [await fixture(), await fixture()];
  const domain = freshDomain();
  const old = await first.owner.addDomain(
    first.project.id,
    first.project.id,
    domain,
  );
  const next = await second.owner.addDomain(
    second.project.id,
    second.project.id,
    domain,
  );

  publish(old.record);
  await first.owner.checkDomain(first.project.id, old.id);
  publish(next.record);
  expect(
    await second.owner.checkDomain(second.project.id, next.id),
  ).toMatchObject({ status: 'unproven', proof: 'held' });

  // One resolver still has the old code, so it is not gone yet.
  dns['dns.google'] = { [next.record.name]: [next.record.value] };
  expect(
    await second.owner.checkDomain(second.project.id, next.id),
  ).toMatchObject({ status: 'unproven', proof: 'held' });

  dns['cloudflare-dns.com'] = { [next.record.name]: [next.record.value] };
  expect(
    await second.owner.checkDomain(second.project.id, next.id),
  ).toMatchObject({ status: 'connecting', proof: 'found' });
  expect(
    await first.owner.listDomains(first.project.id, first.project.id),
  ).toMatchObject([{ status: 'unproven' }]);
  // Both projects' histories have the move.
  expect(await domainEvents(first.project.id)).toContain(
    'site_domain.released',
  );
  expect(await domainEvents(second.project.id)).not.toContain(
    'site_domain.released',
  );
});

it('frees the domains of an archived app and a deleted workspace', async () => {
  const [first, second, third] = [
    await fixture(),
    await fixture(),
    await fixture(),
  ];
  const domain = freshDomain();
  const claims = [];

  // Every code stays in DNS, so only letting go frees the domain.
  for (const { owner, project } of [first, second, third]) {
    const claim = await owner.addDomain(project.id, project.id, domain);
    publish(claim.record);
    claims.push(claim.id);
  }

  await first.owner.checkDomain(first.project.id, claims[0]!);
  expect(
    await second.owner.checkDomain(second.project.id, claims[1]!),
  ).toMatchObject({ proof: 'held' });

  await createProjects(db, first.ownerId).archivePart(
    first.project.id,
    first.project.id,
    1,
  );
  await expect(
    first.owner.checkDomain(first.project.id, claims[0]!),
  ).rejects.toMatchObject({ code: 'access_denied' });
  expect(
    await second.owner.checkDomain(second.project.id, claims[1]!),
  ).toMatchObject({ status: 'connecting' });

  await createManagement(db, second.ownerId).deleteWorkspace(
    second.workspace.id,
  );
  expect(
    await third.owner.checkDomain(third.project.id, claims[2]!),
  ).toMatchObject({ status: 'connecting' });
});

it('gives a domain to one site when two prove it at the same moment', async () => {
  const fixtures = [await fixture(), await fixture()];
  const domain = freshDomain();
  const claims = await Promise.all(
    fixtures.map(async ({ owner, project }) => ({
      owner,
      project,
      claim: await owner.addDomain(project.id, project.id, domain),
    })),
  );

  for (const { claim } of claims) {
    publish(claim.record);
  }

  const results = await Promise.all(
    claims.map(({ owner, project, claim }) =>
      owner.checkDomain(project.id, claim.id),
    ),
  );

  expect(results.map(({ proof }) => proof).sort()).toEqual(['found', 'held']);
  expect(results.map(({ status }) => status).sort()).toEqual([
    'connecting',
    'unproven',
  ]);
});

it('lets only people who manage the project change its domains', async () => {
  const { designer, owner, project } = await fixture();
  const other = await fixture();
  const domain = freshDomain();
  const claim = await owner.addDomain(project.id, project.id, domain);
  const denied = { code: 'access_denied' };

  expect(await designer.listDomains(project.id, project.id)).toHaveLength(1);
  await expect(
    designer.addDomain(project.id, project.id, freshDomain()),
  ).rejects.toMatchObject(denied);
  await expect(
    designer.checkDomain(project.id, claim.id),
  ).rejects.toMatchObject(denied);
  await expect(
    designer.removeDomain(project.id, claim.id),
  ).rejects.toMatchObject(denied);
  // Another project's claim, and another project's app.
  await expect(
    other.owner.removeDomain(other.project.id, claim.id),
  ).rejects.toMatchObject(denied);
  await expect(
    other.owner.addDomain(other.project.id, project.id, domain),
  ).rejects.toMatchObject(denied);

  await owner.removeDomain(project.id, claim.id);
  expect(await owner.listDomains(project.id, project.id)).toEqual([]);
  expect(await domainEvents(project.id)).toEqual([
    'site_domain.added',
    'site_domain.removed',
  ]);
});

it('limits how many domains a project has and how often it checks them', async () => {
  const { owner, ownerId, project, workspace } = await fixture();
  const claims = [];

  for (let count = 0; count < 10; count += 1) {
    claims.push(await owner.addDomain(project.id, project.id, freshDomain()));
  }

  await expect(
    owner.addDomain(project.id, project.id, freshDomain()),
  ).rejects.toMatchObject({
    code: 'site_domain_failed',
    details: { reason: 'domains' },
  });

  for (let count = 0; count < 60; count += 10) {
    await db.insert(auditEvents).values(
      Array.from({ length: 10 }, () => ({
        id: crypto.randomUUID(),
        actorId: ownerId,
        workspaceId: workspace.id,
        applicationId: project.id,
        operation: 'site_domain.checked',
        executionId: crypto.randomUUID(),
      })),
    );
  }

  await expect(
    owner.checkDomain(project.id, claims[0]!.id),
  ).rejects.toMatchObject({ details: { reason: 'checks' } });
  expect(
    await db
      .select({ checkedAt: siteDomains.checkedAt })
      .from(siteDomains)
      .where(
        and(
          eq(siteDomains.applicationId, project.id),
          eq(siteDomains.id, claims[0]!.id),
        ),
      ),
  ).toEqual([{ checkedAt: null }]);
});
