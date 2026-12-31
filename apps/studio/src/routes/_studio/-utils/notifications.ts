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
import { usePluginInstalls } from '../-hooks/plugin-installs';
import { readJsonLines } from './json-lines';

export function notificationsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['notifications', userId],
    queryFn: () => listNotifications(),
    staleTime: 2000,
  });
}

export type Notifications = Awaited<ReturnType<typeof listNotifications>>;
type SampleJob = Extract<Notifications[number], { kind: 'sample' }>;
/** What an agent made, for the person to accept or discard. */
export type DraftNotification = Extract<
  Notifications[number],
  { kind: 'draft' }
>;
/** What an agent saved by itself, where the person allows that. */
export type SavedNotification = Extract<
  Notifications[number],
  { kind: 'saved' }
>;

/** What an agent wants to do with a tool that waits for someone. */
export type CallNotification = Extract<Notifications[number], { kind: 'call' }>;
/** What waits for a decision of the person. */
export type DecisionNotification = DraftNotification | CallNotification;

export function isDecision(item: Notification): item is DecisionNotification {
  return item.kind === 'draft' || item.kind === 'call';
}

const empty: Notifications = [];

/** Whether an item list on the collection's screen follows the job already. */
function isWatched(job: Notifications[number], pathname: string) {
  return (
    job.kind === 'sample' &&
    ['queued', 'running'].includes(job.status) &&
    job.command === 'active' &&
    pathname === `/projects/${job.projectId}/data/${job.collectionId}`
  );
}

/** Where an item of a job is, by its place among the job's items. */
function itemStatus(job: SampleJob, index: number) {
  const status = job.states[String(index)];

  if (status === 'completed') {
    return 'added';
  }

  if (job.command === 'stopped' || job.command === 'paused') {
    return job.command;
  }

  if (job.providerWaitUntil && status !== 'failed') {
    return 'waiting';
  }

  if (status === 'running') {
    return 'generating';
  }

  if (status === 'failed') {
    return 'failed';
  }

  if (index < job.completed && Object.keys(job.states).length === 0) {
    return 'added';
  }

  return job.status === 'failed' ? 'not added' : 'queued';
}

/**
 * Streams observe the active collection; the server owns work and history.
 * Each use has its own stream, so only NotificationsProvider uses it.
 */
export function useNotificationUpdates() {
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
      query.state.data?.some((job) => isWatched(job, location.pathname))
        ? false
        : 2000,
  });
  const rows = result.data ?? empty;

  const streaming =
    /\/data\/[^/]+/.test(location.pathname) &&
    rows.some((job) => isWatched(job, location.pathname));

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
                  job.kind === 'sample' &&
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
      if (job.kind !== 'sample') {
        continue;
      }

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

  const installs = usePluginInstalls();

  return useMemo(() => {
    const notifications = rows.map((row) =>
      row.kind === 'sample'
        ? {
            ...row,
            items: Array.from({ length: row.total }, (_, index) =>
              itemStatus(row, index),
            ),
          }
        : row,
    );

    return [...notifications, ...installs].sort(
      (first, second) => second.createdAt - first.createdAt,
    );
  }, [rows, installs]);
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

export type Notification = ReturnType<typeof useNotificationUpdates>[number];
export type SampleNotification = Extract<Notification, { kind: 'sample' }>;
/** Work that Studio does, which can be waited for. */
export type WorkNotification = Extract<
  Notification,
  { kind: 'sample' | 'plugin' }
>;

/** Whether its work is still to be done, even if it is paused. */
export function isUnfinished(item: Notification) {
  if (isDecision(item) || item.kind === 'saved') {
    return false;
  }

  return (
    ['queued', 'running'].includes(item.status) &&
    (item.kind === 'plugin' || item.command !== 'stopped')
  );
}

/** Whether its work is being done now. */
export function isRunning(item: Notification) {
  if (item.kind === 'draft') {
    return item.working;
  }

  if (item.kind === 'saved' || item.kind === 'call') {
    return false;
  }

  return (
    isUnfinished(item) && (item.kind === 'plugin' || item.command === 'active')
  );
}
