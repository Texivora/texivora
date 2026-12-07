import { expect, it, vi } from 'vite-plus/test';
import { createNotesServer, type NotesStorage } from '../src/index';

const context = {
  executionId: 'execution',
  actor: { id: 'owner' },
  scope: { applicationId: 'app', installationId: 'install' },
};

function fixture() {
  const result = {
    id: 'note',
    title: 'Notes',
    body: '',
    revision: 1,
    createdAt: 1,
  };
  const storage = {
    list: vi.fn(async () => ({ items: [result] })),
    create: vi.fn(async () => result),
    update: vi.fn(async () => ({ ...result, revision: 2 })),
  } satisfies NotesStorage;

  return { storage, host: { context, authorize: () => true } };
}

it('reuses the registered capabilities with trusted scope and validated input', async () => {
  const { storage, host } = fixture();
  const server = createNotesServer(storage);
  await server.execute(
    { kind: 'action', name: 'create', input: { title: ' Notes ', body: '' } },
    host,
  );
  expect(storage.create).toHaveBeenCalledWith(context, {
    title: 'Notes',
    body: '',
  });
  await server.execute(
    { kind: 'query', name: 'list', input: { limit: 20 } },
    host,
  );
  await server.execute(
    {
      kind: 'action',
      name: 'update',
      input: { id: 'note', title: 'Notes', body: '', expectedRevision: 1 },
    },
    host,
  );
  expect(storage.list).toHaveBeenCalledWith(context, { limit: 20 });
  expect(storage.update).toHaveBeenCalledWith(context, {
    id: 'note',
    title: 'Notes',
    body: '',
    expectedRevision: 1,
  });
});

it('denies unauthorized requests and invalid scope-bearing inputs before storage', async () => {
  const { storage, host } = fixture();
  const server = createNotesServer(storage);
  await expect(
    server.execute(
      { kind: 'action', name: 'create', input: { title: 'Notes', body: '' } },
      { ...host, authorize: () => false },
    ),
  ).rejects.toMatchObject({ code: 'permission_denied' });
  await expect(
    server.execute(
      {
        kind: 'action',
        name: 'create',
        input: { title: 'Notes', body: '', applicationId: 'sibling' },
      },
      host,
    ),
  ).rejects.toMatchObject({ code: 'invalid_input' });
  expect(storage.create).not.toHaveBeenCalled();
});

it('rejects validation extensions before writes and allows disabling the extension', async () => {
  const { storage, host } = fixture();
  const request = {
    kind: 'action',
    name: 'create',
    input: { title: 'Notes', body: '' },
  } as const;
  await expect(
    createNotesServer(storage, {
      beforeCreate: () => {
        throw new Error('Rejected');
      },
    }).execute(request, host),
  ).rejects.toMatchObject({ code: 'execution_failed' });
  expect(storage.create).not.toHaveBeenCalled();
  await createNotesServer(storage).execute(request, host);
  expect(storage.create).toHaveBeenCalledTimes(1);
});
