import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRouteContext } from '@tanstack/react-router';
import { useEffect, useMemo, useRef } from 'react';
import { listNotifications } from '../../../server/functions';

const empty: Awaited<ReturnType<typeof listNotifications>> = [];

/** The server owns work and history; polling only observes durable progress. */
export function useNotifications() {
  const { user } = useRouteContext({ from: '/_studio' });
  const client = useQueryClient();
  const location = useLocation();
  const seen = useRef(new Map<string, string>());
  const result = useQuery({
    queryKey: ['notifications', user.id],
    queryFn: () => listNotifications(),
    refetchInterval: 2000,
  });
  const rows = result.data ?? empty;

  useEffect(() => {
    for (const job of rows) {
      const version = `${job.completed}:${job.status}`;

      if (seen.current.get(job.id) === version) {
        continue;
      }

      seen.current.set(job.id, version);
      const active = location.pathname.startsWith(
        `/projects/${job.projectId}/data`,
      );
      void client.invalidateQueries({
        queryKey: [
          'collections',
          job.projectId,
          job.partId,
          job.collectionId,
          'development',
        ],
        refetchType: active ? 'active' : 'none',
      });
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
        items: Array.from({ length: job.total }, (_, index) =>
          index < job.completed
            ? 'added'
            : index < job.completed + 5 && job.status === 'running'
              ? 'generating'
              : index < job.completed + 5 && job.status === 'failed'
                ? 'failed'
                : job.status === 'failed'
                  ? 'not added'
                  : 'queued',
        ),
      })),
    [rows],
  );
}

export type Notification = ReturnType<typeof useNotifications>[number];
