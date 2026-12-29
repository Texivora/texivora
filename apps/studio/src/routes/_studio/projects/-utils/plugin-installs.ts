import type { QueryClient } from '@tanstack/react-query';
import { Store } from '@tanstack/react-store';
import { installPlugin } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { addOpenPack } from './icon-packs';
import { type ListedPlugin, refreshPlugins } from './plugins';

/** A plugin that is being installed here, or that could not be. */
export type PluginInstall = {
  projectId: string;
  pluginId: string;
  /** What the plugin is called. */
  plugin: string;
  startedAt: number;
  status: 'running' | 'failed';
  /** How far it is, or null before that is known. */
  percent: number | null;
  /** Why it failed. */
  message?: string;
  /** Stops it. Without this, it is too quick to stop. */
  cancel?: (() => void) | undefined;
};

/**
 * The browser does the work of installing, so this is all there is to know of
 * it. It is kept outside the screens, which people leave in the meantime.
 */
export const pluginInstalls = new Store<readonly PluginInstall[]>([]);

type InstallKey = Pick<PluginInstall, 'projectId' | 'pluginId'>;

export function isInstallOf(
  { projectId, pluginId }: InstallKey,
  install: InstallKey,
) {
  return install.projectId === projectId && install.pluginId === pluginId;
}

/** Forgets an install that failed or is over. */
export function clearInstall(key: InstallKey) {
  pluginInstalls.setState((installs) =>
    installs.filter((install) => !isInstallOf(key, install)),
  );
}

function changeInstall(key: InstallKey, change: Partial<PluginInstall>) {
  pluginInstalls.setState((installs) =>
    installs.map((install) =>
      isInstallOf(key, install) ? { ...install, ...change } : install,
    ),
  );
}

/** Tells how many icons were left out, for a pack that had some. */
function leftOutNotice(leftOut: number) {
  return leftOut > 0
    ? `${leftOut.toLocaleString()} of its icons were left out, because they are too large or use effects that icons here cannot have.`
    : undefined;
}

/** Installs a plugin in a project, unless that is under way. */
export async function startInstall(
  client: QueryClient,
  projectId: string,
  { id: pluginId, name, openPack }: ListedPlugin,
) {
  const key = { projectId, pluginId };
  const running = pluginInstalls.state.find((item) => isInstallOf(key, item));

  if (running?.status === 'running') {
    return;
  }

  const stop = new AbortController();

  clearInstall(key);
  pluginInstalls.setState((installs) => [
    ...installs,
    {
      ...key,
      plugin: name,
      startedAt: Date.now(),
      status: 'running',
      percent: null,
      // One that the workspace has already only takes a moment.
      ...(openPack && { cancel: () => stop.abort() }),
    },
  ]);

  try {
    const leftOut = openPack
      ? await addOpenPack(projectId, openPack, {
          signal: stop.signal,
          onProgress: (percent) =>
            changeInstall(key, {
              percent,
              // With everything there, it only has to be recorded.
              ...(percent === 100 && { cancel: undefined }),
            }),
        })
      : 0;

    if (!openPack) {
      await installPlugin({ data: key });
    }

    await refreshPlugins(client, projectId);
    clearInstall(key);
    notify.success(`Installed ${name}`, leftOutNotice(leftOut));
  } catch (cause) {
    if (stop.signal.aborted) {
      clearInstall(key);

      return;
    }

    const message = cause instanceof Error ? cause.message : 'Try again.';

    changeInstall(key, { status: 'failed', message });
    notify.error(`${name} was not installed`, message);
  }
}
