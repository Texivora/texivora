import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { expect, it, vi } from 'vite-plus/test';
import {
  notificationsQueryOptions,
  refreshSampleQueries,
} from '../src/routes/_studio/-utils/notifications';
import { listNotifications } from '../src/server/functions';

vi.mock('../src/server/functions', () => ({
  listNotifications: vi.fn(),
  streamSampleProgress: vi.fn(),
}));

it('refreshes mounted development previews while keeping live and other projects untouched', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  const base = ['query-preview', 'project', 'backend'];
  const development = [...base, { environment: 'development' }];
  const implicit = [...base, { query: 'implicit development' }];
  const live = [...base, { environment: 'live' }];
  const other = [
    'query-preview',
    'other',
    'backend',
    { environment: 'development' },
  ];

  for (const key of [development, implicit, live, other]) {
    client.setQueryData(key, 'old');
  }

  const request = vi.fn(async () => 'new sample');
  const observer = new QueryObserver(client, {
    queryKey: development,
    queryFn: request,
  });
  const unsubscribe = observer.subscribe(() => undefined);

  try {
    await refreshSampleQueries(
      client,
      { projectId: 'project', partId: 'backend', collectionId: 'posts' },
      false,
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(development)).toBe('new sample');
    expect(client.getQueryState(implicit)?.isInvalidated).toBe(true);
    expect(client.getQueryState(live)?.isInvalidated).toBe(false);
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
  } finally {
    unsubscribe();
    client.clear();
  }
});

it('keeps notification preload failures in their query cache and can recover', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const options = notificationsQueryOptions('owner');
  vi.mocked(listNotifications).mockRejectedValueOnce(
    new Error('Notifications unavailable'),
  );
  await expect(client.prefetchQuery(options)).resolves.toBeUndefined();
  expect(client.getQueryState(options.queryKey)?.status).toBe('error');
  vi.mocked(listNotifications).mockResolvedValueOnce([]);
  await client.prefetchQuery(options);
  expect(client.getQueryState(options.queryKey)?.status).toBe('success');
  expect(client.getQueryData(options.queryKey)).toEqual([]);
  client.clear();
});
