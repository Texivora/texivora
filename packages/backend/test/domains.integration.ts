import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  retiredHostnames,
  siteDomains,
  systemEvents,
  user,
} from '@texivora/database/schema';
import { and, eq, inArray, notInArray } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  afterAll,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  createDomains,
  createDomainUpkeep,
  createManagement,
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

/** The records each resolver has, by type and name. `null` is one down. */
let dns: Record<
  'cloudflare-dns.com' | 'dns.google',
  Record<string, string[]> | null
>;

/** Whether the resolvers' replies are missing a part. */
let cutShort = false;

const recordTypes = { NS: 2, CNAME: 5, TXT: 16 };

function publish(
  record: { name: string; value: string },
  type: keyof typeof recordTypes = 'TXT',
) {
  const key = `${type} ${record.name}`;

  for (const records of Object.values(dns)) {
    if (records) {
      records[key] = [...(records[key] ?? []), record.value];
    }
  }
}

/** What Cloudflare has, by ID, and whether it can be reached. */
const hostnames = new Map<
  string,
  { hostname: string; status: string; ssl: string }
>();
let cloudflareDown = false;

function hostnameReply([id, { hostname, status, ssl }]: [
  string,
  { hostname: string; status: string; ssl: string },
]) {
  return { id, hostname, status, ssl: { status: ssl } };
}

/** Stands in for Cloudflare's custom hostnames. */
function cloudflare(url: URL, init: RequestInit) {
  if (cloudflareDown) {
    return Response.json({ success: false }, { status: 503 });
  }

  const id = url.pathname.split('/custom_hostnames')[1]?.slice(1) ?? '';
  const domain = url.searchParams.get('hostname');
  const found = hostnames.get(id);

  if (init.method === 'POST') {
    const { hostname, ssl } = JSON.parse(String(init.body));

    if (hostname.length > 64 && !ssl.cloudflare_branding) {
      return Response.json({ errors: [{ code: 1469 }] }, { status: 400 });
    }

    if ([...hostnames.values()].some((entry) => entry.hostname === hostname)) {
      return Response.json({ errors: [{ code: 1406 }] }, { status: 409 });
    }

    const entry = { hostname, status: 'pending', ssl: 'initializing' };
    const created = crypto.randomUUID();
    hostnames.set(created, entry);

    return Response.json(
      { result: hostnameReply([created, entry]) },
      { status: 201 },
    );
  }

  if (domain) {
    return Response.json({
      result: [...hostnames]
        .filter(([, entry]) => entry.hostname === domain)
        .map(hostnameReply),
    });
  }

  if (!found) {
    return Response.json({ success: false }, { status: 404 });
  }

  if (init.method === 'DELETE') {
    hostnames.delete(id);
  }

  return Response.json({ result: hostnameReply([id, found]) });
}

/** Changes how Cloudflare is doing with a domain. */
function setHostname(domain: string, status: string, ssl = status) {
  for (const entry of hostnames.values()) {
    if (entry.hostname === domain) {
      Object.assign(entry, { status, ssl });
    }
  }
}

function hostnamesFor(domain: string) {
  return [...hostnames].filter(([, { hostname }]) => hostname === domain);
}

/** Stands in for both resolvers; Cloudflare quotes what it returns. */
async function answer(address: string, init: RequestInit) {
  const url = new URL(address);

  if (url.hostname === 'api.cloudflare.com') {
    return cloudflare(url, init);
  }

  const resolver = url.hostname as keyof typeof dns;
  const name = url.searchParams.get('name')!;
  const type = url.searchParams.get('type') as keyof typeof recordTypes;
  const records = dns[resolver];

  if (!records) {
    return Response.json({ Status: 2 });
  }

  if (cutShort) {
    return Response.json({ Status: 0, TC: true });
  }

  const quoted = resolver === 'cloudflare-dns.com';

  const found = records[`${type} ${name}`];

  return Response.json({
    Status: found ? 0 : 3,
    Answer: found?.map((data) => ({
      name: quoted ? name : `${name}.`,
      type: recordTypes[type],
      data:
        quoted && type === 'TXT'
          ? `"${data.slice(0, 5)}" "${data.slice(5)}"`
          : data,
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
  cloudflareDown = false;
  vi.stubGlobal('fetch', answer);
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
  expect(await owner.listDomains(project.id, project.id)).toMatchObject({
    available: true,
    domains: [{ id: claim.id, status: 'connecting', keptUntil: null }],
  });
});

it('says why a domain is refused', async () => {
  const { owner, project } = await fixture();

  await expect(
    owner.addDomain(project.id, project.id, 'localhost'),
  ).rejects.toMatchObject({ details: { reason: 'invalid' } });
  await expect(
    owner.addDomain(project.id, project.id, 'www.texivora.app'),
  ).rejects.toMatchObject({ details: { reason: 'ours' } });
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
  const moved = { [`TXT ${next.record.name}`]: [next.record.value] };
  dns['dns.google'] = moved;
  expect(
    await second.owner.checkDomain(second.project.id, next.id),
  ).toMatchObject({ status: 'unproven', proof: 'held' });

  dns['cloudflare-dns.com'] = moved;
  expect(
    await second.owner.checkDomain(second.project.id, next.id),
  ).toMatchObject({ status: 'connecting', proof: 'found' });
  expect(
    await first.owner.listDomains(first.project.id, first.project.id),
  ).toMatchObject({ domains: [{ status: 'unproven' }] });
  // Both projects' histories have the move.
  expect(await systemChanges(first.project.id)).toEqual([
    'site_domain.connecting: code_found',
    'site_domain.unproven: proven_elsewhere',
  ]);
  expect(await systemChanges(second.project.id)).toEqual([
    'site_domain.connecting: code_found',
  ]);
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

  expect(
    (await designer.listDomains(project.id, project.id)).domains,
  ).toHaveLength(1);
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
  expect(await owner.listDomains(project.id, project.id)).toMatchObject({
    domains: [],
  });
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

/** Runs the scheduled work once, with every domain of these projects due. */
async function tend(...projectIds: string[]) {
  // The tests share one database, and a run takes only so many.
  await db
    .update(siteDomains)
    .set({ nextCheckAt: null })
    .where(notInArray(siteDomains.applicationId, projectIds));
  await db
    .update(siteDomains)
    .set({ nextCheckAt: new Date(0), busyUntil: null })
    .where(inArray(siteDomains.applicationId, projectIds));
  await db.update(retiredHostnames).set({ dueAt: new Date(0) });
  await createDomainUpkeep(db).tendDomains();
}

/** A project whose domain is proven and served. */
async function connected(domain = freshDomain()) {
  const site = await fixture();
  const claim = await site.owner.addDomain(
    site.project.id,
    site.project.id,
    domain,
  );

  publish(claim.record);
  await site.owner.checkDomain(site.project.id, claim.id);
  await tend(site.project.id);
  setHostname(domain, 'active');
  await tend(site.project.id);

  return { ...site, claim, domain };
}

/** What Texivora changed about a project's domains by itself, and why. */
async function systemChanges(projectId: string) {
  const events = await db
    .select({ operation: systemEvents.operation, reason: systemEvents.reason })
    .from(systemEvents)
    .where(eq(systemEvents.applicationId, projectId));

  return events.map(({ operation, reason }) => `${operation}: ${reason}`);
}

async function statusOf({
  owner,
  project,
}: Awaited<ReturnType<typeof fixture>>) {
  const { domains } = await owner.listDomains(project.id, project.id);

  return domains[0]?.status;
}

it('connects a proven domain once Cloudflare has its certificate', async () => {
  const site = await fixture();
  const { owner, project } = site;
  const domain = freshDomain();
  const claim = await owner.addDomain(project.id, project.id, domain);

  // Cloudflare hears nothing of a domain that nobody proved.
  await tend(project.id);
  expect(hostnamesFor(domain)).toEqual([]);

  publish(claim.record);
  await owner.checkDomain(project.id, claim.id);
  cloudflareDown = true;
  await tend(project.id);
  expect(await statusOf(site)).toBe('connecting');

  cloudflareDown = false;
  await tend(project.id);
  expect(hostnamesFor(domain)).toHaveLength(1);
  setHostname(domain, 'active', 'pending_validation');
  await tend(project.id);
  expect(await statusOf(site)).toBe('connecting');

  setHostname(domain, 'active');
  // Going live takes seeing the code, not just hearing nothing against it.
  const records = dns;
  dns = { 'cloudflare-dns.com': null, 'dns.google': null };
  await tend(project.id);
  expect(await statusOf(site)).toBe('connecting');

  dns = records;
  await tend(project.id);
  expect(await statusOf(site)).toBe('live');
  expect(hostnamesFor(domain)).toHaveLength(1);
  // Looking again changes nothing, so it adds nothing.
  await tend(project.id);
  expect(await systemChanges(project.id)).toEqual([
    'site_domain.connecting: code_found',
    'site_domain.live: connected',
  ]);

  // Its DNS points elsewhere now.
  setHostname(domain, 'moved', 'active');
  await tend(project.id);
  expect(await statusOf(site)).toBe('connecting');
});

it('connects a domain from its one record, without anyone asking', async () => {
  const site = await fixture();
  const { owner, project } = site;
  const domain = freshDomain();
  publish({ name: domain.slice(4), value: 'NS01.domaincontrol.com.' }, 'NS');
  const claim = await owner.addDomain(project.id, project.id, domain);

  expect(claim).toMatchObject({
    checks: 'often',
    pointer: { host: 'www', name: domain },
    provider: { name: 'GoDaddy' },
  });

  // Another claim's record, or our host alone, proves nothing for this one.
  publish({ name: domain, value: 'domains.example.test' }, 'CNAME');
  publish(
    { name: domain, value: `${'0'.repeat(32)}.domains.example.test` },
    'CNAME',
  );
  await tend(project.id);
  expect(await owner.listDomains(project.id, project.id)).toMatchObject({
    domains: [{ status: 'unproven', proof: 'missing', checks: 'often' }],
  });

  publish(claim.pointer, 'CNAME');
  await tend(project.id);
  expect(await statusOf(site)).toBe('connecting');
  await tend(project.id);
  setHostname(domain, 'active');
  await tend(project.id);
  expect(await statusOf(site)).toBe('live');
});

it('looks for a record less often over time, and then stops', async () => {
  const { owner, project } = await fixture();
  const claim = await owner.addDomain(project.id, project.id, freshDomain());
  const hour = 60 * 60 * 1000;

  for (const [age, checks] of [
    [2 * hour, 'sometimes'],
    [31 * 24 * hour, 'stopped'],
  ] as const) {
    await db
      .update(siteDomains)
      .set({ createdAt: new Date(Date.now() - age) })
      .where(eq(siteDomains.id, claim.id));
    await tend(project.id);
    expect(await owner.listDomains(project.id, project.id)).toMatchObject({
      domains: [{ status: 'unproven', checks }],
    });
  }
});

it('connects a domain too long for a certificate of its own', async () => {
  const domain = `a-rather-long-name-for-a-site.${freshDomain()}`;
  expect(domain.length).toBeGreaterThan(64);
  expect(await statusOf(await connected(domain))).toBe('live');
});

it('keeps a domain for a few days after its code is gone', async () => {
  const site = await connected();
  const { claim, domain, project } = site;
  const records = dns;

  // No answer is not a missing code.
  dns = { 'cloudflare-dns.com': null, 'dns.google': null };
  await tend(project.id);
  expect(await statusOf(site)).toBe('live');

  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  await tend(project.id);
  expect(await statusOf(site)).toBe('failing');

  dns = records;
  await tend(project.id);
  expect(await statusOf(site)).toBe('live');

  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  await tend(project.id);
  await db
    .update(siteDomains)
    .set({ missingSince: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) })
    .where(eq(siteDomains.id, claim.id));

  // Its time is up, but it takes an answer to lose a domain.
  dns = { 'cloudflare-dns.com': null, 'dns.google': null };
  await tend(project.id);
  expect(await statusOf(site)).toBe('failing');

  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  await tend(project.id);
  expect(await statusOf(site)).toBe('unproven');
  await tend(project.id);
  expect(hostnamesFor(domain)).toEqual([]);
  expect(await systemChanges(project.id)).toEqual([
    'site_domain.connecting: code_found',
    'site_domain.live: connected',
    'site_domain.failing: code_missing',
    'site_domain.live: code_restored',
    'site_domain.failing: code_missing',
    'site_domain.unproven: code_missing_too_long',
  ]);
});

it('starts the grace period over even while Cloudflare is down', async () => {
  const site = await connected();
  const { claim, project } = site;
  const records = dns;
  await db
    .update(siteDomains)
    .set({
      status: 'failing',
      missingSince: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
    })
    .where(eq(siteDomains.id, claim.id));

  cloudflareDown = true;
  await tend(project.id);
  cloudflareDown = false;
  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  await tend(project.id);
  expect(await statusOf(site)).toBe('failing');
  dns = records;
});

it('leaves a domain to the run that has it, and keeps a new request', async () => {
  const site = await fixture();
  const { owner, project } = site;
  const domain = freshDomain();
  const claim = await owner.addDomain(project.id, project.id, domain);
  publish(claim.record);
  await owner.checkDomain(project.id, claim.id);

  // Someone asks for a check while Cloudflare is being asked, and another
  // run starts.
  const upkeep = createDomainUpkeep(db);
  let asked = false;
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    if (init.method === 'POST' && !asked) {
      asked = true;
      await owner.checkDomain(project.id, claim.id);
      await upkeep.tendDomains();
    }

    return answer(address, init);
  });
  await upkeep.tendDomains();
  expect(asked).toBe(true);
  expect(hostnamesFor(domain)).toHaveLength(1);
  expect(
    await db
      .select()
      .from(retiredHostnames)
      .where(eq(retiredHostnames.domain, domain)),
  ).toEqual([]);
  const [row] = await db
    .select()
    .from(siteDomains)
    .where(eq(siteDomains.id, claim.id));
  // The request stands, so the next run looks again.
  expect(row!.nextCheckAt!.getTime()).toBeLessThanOrEqual(Date.now());
});

it('takes the old hostname away before it connects a new owner', async () => {
  const old = await connected();
  const { domain } = old;
  const [[oldId]] = hostnamesFor(domain) as [[string, unknown]];
  const next = await fixture();
  const claim = await next.owner.addDomain(
    next.project.id,
    next.project.id,
    domain,
  );

  dns = { 'cloudflare-dns.com': {}, 'dns.google': {} };
  publish(claim.record);
  await next.owner.checkDomain(next.project.id, claim.id);
  // The old site is off the domain before the new one is on it.
  expect(await statusOf(old)).toBe('unproven');
  expect(await statusOf(next)).toBe('connecting');

  cloudflareDown = true;
  await tend(next.project.id);
  expect(hostnamesFor(domain).map(([id]) => id)).toEqual([oldId]);

  cloudflareDown = false;
  await tend(next.project.id);
  expect(hostnamesFor(domain)).toHaveLength(1);
  expect(hostnamesFor(domain)[0]![0]).not.toBe(oldId);
  expect(await statusOf(next)).toBe('connecting');
});

it('removes the hostname of a domain that was removed or left behind', async () => {
  const { claim, domain, owner, project } = await connected();

  await owner.removeDomain(project.id, claim.id);
  await tend(project.id);
  expect(hostnamesFor(domain)).toEqual([]);

  // One that a run made but could not record is replaced.
  const left = freshDomain();
  const again = await owner.addDomain(project.id, project.id, left);
  hostnames.set('left-behind', {
    hostname: left,
    status: 'active',
    ssl: 'active',
  });
  publish(again.record);
  await owner.checkDomain(project.id, again.id);
  await tend(project.id);
  await tend(project.id);
  expect(hostnames.has('left-behind')).toBe(false);
  expect(hostnamesFor(left)).toHaveLength(1);
});
