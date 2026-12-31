import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import { applicationGrants, user } from '@texivora/database/schema';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import {
  createManagement,
  createPluginServers,
  createRole,
  createSharing,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['WORKSPACE_IMAGES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const { db } = createDatabase(binding);
const bucket = (await runtime.getR2Bucket(
  'WORKSPACE_IMAGES',
)) as unknown as R2Bucket;

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});

afterAll(() => runtime.dispose());

async function project() {
  const ownerId = crypto.randomUUID();
  const readerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, readerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Test',
      emailVerified: false,
    })),
  );
  const management = createManagement(db, ownerId);
  const workspace = await management.saveWorkspace({ name: 'Files' });
  const { id } = await management.saveApplication(workspace.id, {
    name: 'Files',
    description: '',
    externalUrl: '',
  });

  function as(actorId: string) {
    const plugins = createPluginServers(
      db,
      actorId,
      crypto.randomUUID(),
      undefined,
      bucket,
    );

    return {
      ask: (name: string, input?: unknown) =>
        plugins.run(id, 'files', { kind: 'query', name, input }),
      act: (name: string, input?: unknown) =>
        plugins.run(id, 'files', { kind: 'action', name, input }),
      upload: async (text: string, action = 'upload') => {
        const bytes = new TextEncoder().encode(text);

        return (await plugins.uploadFile(id, 'files', { action, bytes })).id;
      },
      clear: () => plugins.clearUploads(),
      read: async (file: string) =>
        (await plugins.readFile(id, 'files', file))?.text(),
    };
  }

  return { id, ownerId, readerId, workspace, as, owner: as(ownerId) };
}

type Files = { id: string; name: string; content: string }[];
type Versions = { id: string; content: string; savedAt: number }[];

/** What the sites of a project serve. */
async function onSite(projectId: string) {
  const { results } = await binding
    .prepare('SELECT path, content FROM site_files WHERE application_id = ?')
    .bind(projectId)
    .all();

  return results;
}

it('replaces a file at the same address, and goes back to what it was', async () => {
  const { id, owner } = await project();
  const first = await owner.upload('first');
  await owner.act('upload', { name: 'Resume.pdf', content: first });
  const [file] = (await owner.ask('list')) as Files;
  expect(await onSite(id)).toEqual([]);

  await owner.act('setPublic', { id: file!.id, isPublic: true });
  const second = await owner.upload('second', 'replace');
  await owner.act('replace', { id: file!.id, content: second });
  expect(await onSite(id)).toEqual([
    { path: 'files/Resume.pdf', content: second },
  ]);

  const versions = (await owner.ask('versions', { id: file!.id })) as Versions;
  const older = versions.find(({ content }) => content === first);
  const { id: after, savedAt } = versions[0]!;
  expect(
    await owner.ask('versions', {
      id: file!.id,
      after: { id: after, savedAt },
    }),
  ).toEqual([older]);
  expect(
    await owner.ask('versions', { id: file!.id, version: older!.id }),
  ).toEqual([older]);
  await owner.act('restore', { id: file!.id, version: older!.id });
  expect(await onSite(id)).toEqual([
    { path: 'files/Resume.pdf', content: first },
  ]);
  expect(await owner.read(first)).toBe('first');
});

it('counts only the uploads that are used', async () => {
  const { id, owner } = await project();
  await owner.act('write', { name: 'README', text: 'Read this' });
  const content = await owner.upload('refused');
  await expect(
    owner.act('upload', { name: 'readme', content }),
  ).rejects.toThrow('already a file called readme');
  const kept = await bucket.list({ prefix: `projects/${id}/plugins/files/` });
  expect(kept.objects).toHaveLength(1);

  // It is still there for another try.
  await owner.act('upload', { name: 'other.txt', content });
  expect(await owner.read(content)).toBe('refused');

  await expect(
    owner.act('replace', { id: 'gone', content: await owner.upload('more') }),
  ).rejects.toThrow('not there any more');
  expect(
    (await bucket.list({ prefix: `projects/${id}/plugins/files/` })).objects,
  ).toHaveLength(2);

  // After some days it is gone, whether or not anybody uploads something else.
  const late = await owner.upload('late');
  const nextWeek = Date.now() + 9 * 24 * 60 * 60 * 1000;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(nextWeek);

  try {
    await expect(
      owner.act('upload', { name: 'late.txt', content: late }),
    ).rejects.toThrow('was not uploaded');
    await owner.clear();
  } finally {
    clock.mockRestore();
  }

  expect((await bucket.list({ prefix: 'uploads/' })).objects).toEqual([]);
});

it('takes a removed file off the site, and recovers it once its name is free', async () => {
  const { id, owner } = await project();
  await owner.act('write', { name: 'notes.txt', text: 'Old' });
  const [old] = (await owner.ask('list')) as Files;
  await owner.act('setPublic', { id: old!.id, isPublic: true });
  await owner.act('remove', { id: old!.id });
  expect(await onSite(id)).toEqual([]);

  await owner.act('write', { name: 'Notes.txt', text: 'New' });
  await expect(owner.act('recover', { id: old!.id })).rejects.toThrow(
    'another file called notes.txt',
  );
  const [current] = (await owner.ask('list')) as Files;
  await owner.act('rename', { id: current!.id, name: 'other.txt' });
  await owner.act('recover', { id: old!.id });

  expect(await owner.ask('read', { id: old!.id })).toMatchObject({
    text: 'Old',
    isPublic: false,
  });
});

it('writes text into the file that has the name', async () => {
  const { owner } = await project();
  await owner.act('write', { name: 'resume.tex', text: 'one' });
  await owner.act('write', { name: 'resume.tex', text: 'two' });
  const [file, ...others] = (await owner.ask('list')) as Files;

  expect(others).toEqual([]);
  expect(await owner.ask('read', { id: file!.id })).toMatchObject({
    text: 'two',
  });
  await expect(
    owner.act('write', { name: 'resume.pdf', text: 'three' }),
  ).rejects.toThrow('Only text can be written');
});

it('gives nothing to another project, or to a role that can’t have it', async () => {
  const { id, ownerId, readerId, workspace, as, owner } = await project();
  const other = await project();
  const content = await owner.upload('secret');
  await owner.act('upload', { name: 'secret.txt', content });

  // The ID says what is in it, so someone else could know that.
  await expect(
    other.owner.act('upload', { name: 'secret.txt', content }),
  ).rejects.toThrow('was not uploaded');
  expect(await other.owner.read(content)).toBeUndefined();
  await expect(as(other.ownerId).read(content)).rejects.toThrow();

  const role = await createRole(db, ownerId, workspace.id, {
    name: 'Lister',
    startsWith: 'nothing',
    except: ['files.list'],
  });
  await db
    .insert(applicationGrants)
    .values({ applicationId: id, userId: readerId, role: 'viewer' });
  await createSharing(db, {
    id: ownerId,
    email: `${ownerId}@example.test`,
  }).changeRole(id, readerId, role);
  const reader = as(readerId);
  expect(await reader.ask('list')).toHaveLength(1);
  await expect(reader.read(content)).rejects.toThrow();
  await expect(reader.upload('mine')).rejects.toThrow();
});
