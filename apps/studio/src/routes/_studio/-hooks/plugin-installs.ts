import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { useEffect, useMemo, useRef } from 'react';
import { dismissPluginInstall } from '../../../server/functions';
import type { Notifications } from '../-utils/notifications';
import { refreshPlugins } from '../projects/-utils/plugins';

/**
 * The plugin installs to notify about. The Plugins screen shows them itself,
 * so while it is open its project's are left out, and the finished ones have
 * been seen.
 */
export function usePluginInstalls(notifications: Notifications) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const { mutate: dismiss } = useMutation({ mutationFn: dismissPluginInstall });
  const statuses = useRef(new Map<string, string>());
  const dismissed = useRef(new Set<string>());
  const installs = useMemo(
    () => notifications.filter((item) => item.kind === 'plugin'),
    [notifications],
  );
  const shownProject = /^\/projects\/([^/]+)\/plugins(?:\/|$)/.exec(
    pathname,
  )?.[1];

  useEffect(() => {
    for (const { id, projectId, status } of installs) {
      const previous = statuses.current.get(id);
      statuses.current.set(id, status);

      // Its icons can be used now, wherever the person is.
      if (status !== 'running' && status !== previous) {
        void refreshPlugins(client, projectId);
      }

      if (
        projectId === shownProject &&
        status !== 'running' &&
        !dismissed.current.has(id)
      ) {
        dismissed.current.add(id);
        dismiss({ data: { installId: id } });
      }
    }
  }, [installs, shownProject, client, dismiss]);

  return useMemo(
    () =>
      installs.filter(
        ({ id, projectId }) =>
          projectId !== shownProject && !dismissed.current.has(id),
      ),
    [installs, shownProject],
  );
}
