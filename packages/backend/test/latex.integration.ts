import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import { applicationGrants, user } from '@texivora/database/schema';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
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

const asked: { source: string; engine: string }[] = [];

/** Stands in for the container: the PDF is what LaTeX got. */
const standIn = {
  makePdf: async (document: (typeof asked)[number]) => {
    asked.push(document);

    return document.source.includes('\\wrong')
      ? { problem: 'Line 2: LaTeX does not know \\wrong.' }
      : { pdf: new TextEncoder().encode(`PDF of ${document.source}`).buffer };
  },
};

type Files = { id: string; name: string; content: string }[];

async function person() {
  const id = crypto.randomUUID();
  await db.insert(user).values({
    id,
    email: `${id}@example.test`,
    name: 'Test',
    emailVerified: false,
  });

  return id;
}

async function project() {
  const ownerId = await person();
  const management = createManagement(db, ownerId);
  const workspace = await management.saveWorkspace({ name: 'LaTeX' });
  const { id } = await management.saveApplication(workspace.id, {
    name: 'LaTeX',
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
      standIn,
    );

    return {
      write: (text: string) =>
        plugins.run(id, 'files', {
          kind: 'action',
          name: 'write',
          input: { name: 'resume.tex', text },
        }) as Promise<Files[number]>,
      list: () =>
        plugins.run(id, 'files', {
          kind: 'query',
          name: 'list',
        }) as Promise<Files>,
      savePdf: (fileId: string) =>
        plugins.run(id, 'latex', {
          kind: 'action',
          name: 'savePdf',
          input: { id: fileId },
        }),
      documents: () =>
        plugins.run(id, 'latex', { kind: 'query', name: 'documents' }),
      upload: (text: string) =>
        plugins.uploadFile(id, 'files', {
          action: 'replace',
          bytes: new TextEncoder().encode(text),
        }),
      passToLatex: (file: string) =>
        plugins.passFile(id, { from: 'files', to: 'latex', id: file }),
      read: async (file: string) =>
        (await plugins.readFile(id, 'files', file))?.text(),
    };
  }

  return { id, ownerId, workspace, as, owner: as(ownerId) };
}

it('makes a PDF beside its document, and puts the next one in its place', async () => {
  const { owner } = await project();
  const { id } = await owner.write('one');
  const made = await owner.savePdf(id);
  expect(asked.at(-1)).toEqual({
    source: 'one',
    engine: 'pdflatex',
  });
  await owner.write('two');
  expect(await owner.savePdf(id)).toEqual(made);

  // A mistake changes nothing, and its reason gets to the person.
  await owner.write('\\wrong');
  await expect(owner.savePdf(id)).rejects.toThrow(
    'Line 2: LaTeX does not know \\wrong.',
  );
  const files = await owner.list();
  expect(files.map(({ name }) => name)).toEqual(['resume.pdf', 'resume.tex']);
  expect(await owner.read(files[0]!.content)).toBe('PDF of two');
  // What a tool can make a PDF of, by its name.
  expect(await owner.documents()).toEqual([{ id, name: 'resume.tex' }]);
});

it('does nothing through LaTeX that someone can’t do themselves', async () => {
  const { id, ownerId, workspace, as, owner } = await project();
  const document = await owner.write('secret');
  const other = await project();
  await expect(other.owner.savePdf(document.id)).rejects.toThrow(
    'not there any more',
  );

  const readerId = await person();
  await expect(as(readerId).savePdf(document.id)).rejects.toThrow();
  const role = await createRole(db, ownerId, workspace.id, {
    name: 'Reader',
    startsWith: 'nothing',
    except: ['files.list', 'files.replace', 'latex.savePdf', 'latex.makePdf'],
  });
  await db
    .insert(applicationGrants)
    .values({ applicationId: id, userId: readerId, role: 'viewer' });
  await createSharing(db, {
    id: ownerId,
    email: `${ownerId}@example.test`,
  }).changeRole(id, readerId, role);
  const reader = as(readerId);
  await expect(reader.savePdf(document.id)).rejects.toThrow();
  // They see its ID in the list, and still get nothing that is in it.
  await expect(reader.passToLatex(document.content)).rejects.toThrow();
  await reader.passToLatex((await reader.upload('mine')).id);
  expect(await owner.list()).toHaveLength(1);
});
