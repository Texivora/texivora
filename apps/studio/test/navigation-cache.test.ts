import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { loadStudioData } from '../src/routes/_studio/-utils/queries';
import { listProjects, listWorkspaces } from '../src/server/functions';

vi.mock('../src/server/functions', () => ({
  listProjects: vi.fn(),
  listWorkspaces: vi.fn(),
}));

afterEach(() => vi.resetAllMocks());

test('cached navigation resolves while stale data revalidates in the background', async () => {
  const client = new QueryClient();
  client.setQueryData(['workspaces'], [], { updatedAt: 1 });
  client.setQueryData(['applications'], [], { updatedAt: 1 });
  vi.mocked(listWorkspaces).mockImplementation(() => new Promise(() => {}));
  vi.mocked(listProjects).mockImplementation(() => new Promise(() => {}));
  await expect(loadStudioData(client)).resolves.toEqual({
    workspaces: [],
    applications: [],
  });
  expect(listWorkspaces).toHaveBeenCalledTimes(1);
  expect(listProjects).toHaveBeenCalledTimes(1);
  client.clear();
});
