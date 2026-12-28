import { getRouteApi } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { isInstallOf, pluginInstalls } from '../../../-utils/plugin-installs';
import type { ListedPlugin } from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The install of a plugin in the open project, if it runs or has failed. */
export function usePluginInstall({ id: pluginId }: ListedPlugin) {
  const { projectId } = projectRoute.useParams();

  return useStore(pluginInstalls, (installs) =>
    installs.find((install) => isInstallOf({ projectId, pluginId }, install)),
  );
}
