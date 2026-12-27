import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { firstPageId } from '../src/routes/_studio/projects/-utils/open-app';
import { getPage, listPages, type listProjects } from '../src/server/functions';

vi.mock('../src/server/functions', () => ({
  getPage: vi.fn(),
  listPages: vi.fn(),
}));

afterEach(() => vi.resetAllMocks());

test('an app opens at its next page when the one the project list names was deleted', async () => {
  const project = {
    id: 'project',
    parts: [{ id: 'app', firstPageId: 'deleted' }],
  } as Awaited<ReturnType<typeof listProjects>>[number];
  vi.mocked(getPage).mockRejectedValue(new Error('Access denied'));
  vi.mocked(listPages).mockResolvedValue([{ id: 'next' }] as Awaited<
    ReturnType<typeof listPages>
  >);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  await expect(firstPageId(client, project, 'app')).resolves.toBe('next');
  client.clear();
});
