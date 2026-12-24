import {
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useLocation, useRouteContext } from '@tanstack/react-router';
import { useEffect, useMemo, useRef } from 'react';
import {
  listNotifications,
  streamSampleProgress,
} from '../../../server/functions';
import { readJsonLines } from './json-lines';

export function notificationsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['notifications', userId],
    queryFn: () => listNotifications(),
    staleTime: 2000,
  });
}

type Notifications = Awaited<ReturnType<typeof listNotifications>>;

const empty: Notifications = [];

/** Streams observe the active collection; the server owns work and history. */
export function useNotifications() {
  const { user } = useRouteContext({ from: '/_studio' });
  const client = useQueryClient();
  const location = useLocation();
  const seen = useRef(new Map<string, string>());
  // One key for every render, so that an update does not restart the stream.
  const notificationsQuery = useMemo(
    () => notificationsQueryOptions(user.id),
    [user.id],
  );
  const result = useQuery({
    ...notificationsQuery,
    refetchInterval: (query) =>
      query.state.data?.some(
        (job) =>
          ['queued', 'running'].includes(job.status) &&
          job.command === 'active' &&
          location.pathname ===
            `/projects/${job.projectId}/data/${job.collectionId}`,
      )
        ? false
        : 2000,
  });
  const rows = result.data ?? empty;

  const streaming =
    /\/data\/[^/]+/.test(location.pathname) &&
    rows.some(
      (job) =>
        ['queued', 'running'].includes(job.status) &&
        job.command === 'active' &&
        location.pathname ===
          `/projects/${job.projectId}/data/${job.collectionId}`,
    );

  useEffect(() => {
    if (!streaming) {
      return;
    }

    const controller = new AbortController();

    async function observe() {
      while (!controller.signal.aborted) {
        try {
          const progress = await streamSampleProgress({
            signal: controller.signal,
          });

          for await (const snapshot of readJsonLines<Notifications>(progress)) {
            if (controller.signal.aborted) {
              return;
            }

            client.setQueryData(notificationsQuery.queryKey, snapshot);

            if (
              !snapshot.some(
                (job) =>
                  ['queued', 'running'].includes(job.status) &&
                  job.command === 'active',
              )
            ) {
              return;
            }
          }
        } catch {
          if (!controller.signal.aborted) {
            await client.invalidateQueries({
              queryKey: notificationsQuery.queryKey,
            });
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      }
    }

    void observe();

    return () => controller.abort();
  }, [
    client.invalidateQueries,
    client.setQueryData,
    notificationsQuery.queryKey,
    streaming,
  ]);

  useEffect(() => {
    for (const job of rows) {
      const version = `${job.completed}:${job.status}:${job.command}:${JSON.stringify(job.states)}`;

      if (seen.current.get(job.id) === version) {
        continue;
      }

      seen.current.set(job.id, version);
      const active = location.pathname.startsWith(
        `/projects/${job.projectId}/data`,
      );
      void refreshSampleQueries(client, job, active);
    }
  }, [rows, location.pathname, client]);

  return useMemo(
    () =>
      rows.map((job) => ({
        ...job,
        message:
          job.status === 'failed'
            ? 'Generation stopped. Earlier items were kept; remaining items were not added.'
            : undefined,
        items: Array.from({ length: job.total }, (_, index) => {
          const status = job.states[String(index)];

          return status === 'completed'
            ? 'added'
            : job.command === 'stopped'
              ? 'stopped'
              : job.command === 'paused'
                ? 'paused'
                : job.providerWaitUntil && status !== 'failed'
                  ? 'waiting'
                  : status === 'running'
                    ? 'generating'
                    : status === 'failed'
                      ? 'failed'
                      : index < job.completed &&
                          Object.keys(job.states).length === 0
                        ? 'added'
                        : job.status === 'failed'
                          ? 'not added'
                          : 'queued';
        }),
      })),
    [rows],
  );
}

/** Completed development samples affect collection rows and mounted query previews. */
export function refreshSampleQueries(
  client: QueryClient,
  job: { projectId: string; partId: string; collectionId: string },
  active: boolean,
) {
  return Promise.all([
    client.invalidateQueries({
      queryKey: ['query-preview', job.projectId],
      predicate: (query) => {
        const request = query.queryKey[3];

        return (
          typeof request === 'object' &&
          request !== null &&
          (!('environment' in request) || request.environment !== 'live')
        );
      },
    }),
    client.invalidateQueries({
      queryKey: [
        'collections',
        job.projectId,
        job.partId,
        job.collectionId,
        'development',
      ],
      refetchType: active ? 'active' : 'none',
    }),
  ]);
}

export type Notification = ReturnType<typeof useNotifications>[number];
