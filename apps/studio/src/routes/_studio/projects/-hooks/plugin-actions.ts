import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { PageAction } from '@texivora/kernel';
import { pluginsQueryOptions } from '../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What elements can do with the plugins that the project has. */
export function usePluginActions({ enabled = true } = {}) {
  const { projectId } = projectRoute.useParams();
  const plugins = useQuery({ ...pluginsQueryOptions(projectId), enabled });
  const actions = plugins.data?.flatMap(
    ({ id, installation, elementActions }) =>
      installation
        ? elementActions.map((action) => ({ plugin: id, ...action }))
        : [],
  );

  return { actions, isLoaded: plugins.isSuccess };
}

/** What the action of an element does, if it is one of a plugin. */
export function usePluginAction(action: PageAction | undefined) {
  const isPlugins = action?.type === 'plugin';
  const { actions, isLoaded } = usePluginActions({ enabled: isPlugins });
  const found =
    isPlugins &&
    actions?.find(
      ({ plugin, name }) => plugin === action.plugin && name === action.action,
    );

  return {
    pluginAction: found || undefined,
    /** Its plugin is not installed, so publishing refuses the page. */
    isMissing: isPlugins && isLoaded && !found,
  };
}
