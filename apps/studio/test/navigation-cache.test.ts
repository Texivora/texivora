import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { loadStudioData } from '../src/routes/_studio/-utils/queries';
import { listApplications, listWorkspaces } from '../src/server/functions';

vi.mock('../src/server/functions', () => ({
  listApplications: vi.fn(),
  listWorkspaces: vi.fn(),
}));

afterEach(() => vi.resetAllMocks());

test('cold navigation waits for data and does not fetch twice', async () => {
  const client = new QueryClient();
  vi.mocked(listWorkspaces).mockResolvedValue([]);
  vi.mocked(listApplications).mockResolvedValue([]);
  await expect(loadStudioData(client, 'owner')).resolves.toEqual({
    workspaces: [],
    applications: [],
  });
  expect(listWorkspaces).toHaveBeenCalledTimes(1);
  expect(listApplications).toHaveBeenCalledTimes(1);
  client.clear();
});

test('cached navigation resolves while stale data revalidates in the background', async () => {
  const client = new QueryClient();
  client.setQueryData(['workspaces', 'owner'], [], { updatedAt: 1 });
  client.setQueryData(['applications', 'owner'], [], { updatedAt: 1 });
  vi.mocked(listWorkspaces).mockImplementation(() => new Promise(() => {}));
  vi.mocked(listApplications).mockImplementation(() => new Promise(() => {}));
  await expect(loadStudioData(client, 'owner')).resolves.toEqual({
    workspaces: [],
    applications: [],
  });
  expect(listWorkspaces).toHaveBeenCalledTimes(1);
  expect(listApplications).toHaveBeenCalledTimes(1);
  client.clear();
});

test('a different actor cannot reuse the previous actor cache', async () => {
  const client = new QueryClient();
  client.setQueryData(['workspaces', 'owner'], [{ id: 'private' }]);
  client.setQueryData(['applications', 'owner'], [{ id: 'private' }]);
  vi.mocked(listWorkspaces).mockResolvedValue([]);
  vi.mocked(listApplications).mockResolvedValue([]);
  await expect(loadStudioData(client, 'client')).resolves.toEqual({
    workspaces: [],
    applications: [],
  });
  expect(listWorkspaces).toHaveBeenCalledTimes(1);
  client.clear();
});

test('cold navigation propagates server errors to the route error state', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.mocked(listWorkspaces).mockRejectedValue(new Error('Unavailable'));
  vi.mocked(listApplications).mockResolvedValue([]);
  await expect(loadStudioData(client, 'owner')).rejects.toThrow('Unavailable');
  client.clear();
});
