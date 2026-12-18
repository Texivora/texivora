import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vite-plus/test';
import { startSampleJob } from '../src/routes/_studio/-utils/sample-job';
import { startSampleJob as enqueue } from '../src/server/functions';

vi.mock('../src/server/functions', () => ({ startSampleJob: vi.fn() }));
vi.mock('../src/routes/_studio/-utils/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn() },
}));

it('submits one durable job rather than driving batches from the browser', async () => {
  vi.mocked(enqueue).mockReset().mockResolvedValue({ id: 'job' });
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  await startSampleJob(
    {
      id: 'job',
      projectId: 'project',
      partId: 'backend',
      collectionId: 'collection',
      collection: 'Posts',
      project: 'Project',
      count: 20,
    },
    'Fictional posts',
    client,
  );
  expect(enqueue).toHaveBeenCalledExactlyOnceWith({
    data: {
      id: 'job',
      projectId: 'project',
      partId: 'backend',
      collectionId: 'collection',
      count: 20,
      prompt: 'Fictional posts',
    },
  });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
});

it('rechecks persisted notifications after an uncertain submission without retrying inserts', async () => {
  vi.mocked(enqueue)
    .mockReset()
    .mockRejectedValue(new Error('Connection lost'));
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  await startSampleJob(
    {
      id: 'job',
      projectId: 'project',
      partId: 'backend',
      collectionId: 'collection',
      collection: 'Posts',
      project: 'Project',
      count: 20,
    },
    '',
    client,
  );
  expect(enqueue).toHaveBeenCalledTimes(1);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
});
