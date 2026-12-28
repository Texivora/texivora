import { useLocation } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { useEffect, useMemo } from 'react';
import {
  type PluginInstall,
  pluginInstalls,
} from '../projects/-utils/plugin-installs';
import { useWorkspace } from './workspace';

/** An install to notify about, and where it happens. */
export type PluginNotification = PluginInstall & {
  kind: 'plugin';
  id: string;
  createdAt: number;
  workspaceId: string;
  workspace: string;
  project: string;
};

/** Has the browser ask before leaving ends an install, wherever one is. */
export function useInstallWarning() {
  const running = useStore(pluginInstalls, (installs) =>
    installs.some(({ status }) => status === 'running'),
  );

  useEffect(() => {
    if (!running) {
      return;
    }

    // The browser does the work, so leaving ends it.
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);
}

/**
 * The plugin installs to notify about. The Plugins screen shows its project's
 * itself, so while it is open they are left out.
 */
export function usePluginInstalls() {
  const { pathname } = useLocation();
  const { applications, workspaces } = useWorkspace();
  const installs = useStore(pluginInstalls, (current) => current);
  const shownProject = /^\/projects\/([^/]+)\/plugins(?:\/|$)/.exec(
    pathname,
  )?.[1];

  return useMemo(
    () =>
      installs.flatMap((install): PluginNotification[] => {
        const { projectId, pluginId, startedAt } = install;
        const project = applications.data?.find(({ id }) => id === projectId);

        if (!project || projectId === shownProject) {
          return [];
        }

        const { workspaceId } = project;

        return [
          {
            ...install,
            kind: 'plugin',
            id: `${projectId}:${pluginId}`,
            createdAt: startedAt,
            workspaceId,
            workspace:
              workspaces.data?.find(({ id }) => id === workspaceId)?.name ?? '',
            project: project.name,
          },
        ];
      }),
    [installs, applications.data, workspaces.data, shownProject],
  );
}
