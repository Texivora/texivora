import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, useChildMatches } from '@tanstack/react-router';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  openPacksQueryOptions,
  packSamplesQueryOptions,
} from '../../../-utils/icon-packs';
import {
  isPluginAt,
  type ListedPlugin,
  offeredPlugins,
  pluginsQueryOptions,
} from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open packs that the workspace can add, which only its owner may do. */
export function useOpenPacks() {
  const canManage = useProjectPermission('workspace.manageProject');

  return useQuery({
    ...openPacksQueryOptions(),
    enabled: canManage,
    select: (packs) => (canManage ? packs : []),
  });
}

/** The plugins to list, with the open packs that the workspace lacks last. */
export function useProjectPlugins(): ListedPlugin[] {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('workspace.installPlugins');
  const { data } = useSuspenseQuery(pluginsQueryOptions(projectId));
  const { data: openPacks = [] } = useOpenPacks();
  const origins = new Set(data.map(({ origin }) => origin));

  return [
    ...offeredPlugins(data, canDesign),
    ...openPacks.filter(({ origin }) => !origins.has(origin)),
  ];
}

/** The plugin whose page has `pluginId` in its address. */
export function useProjectPlugin(pluginId: string) {
  const plugin = useProjectPlugins().find((item) => isPluginAt(item, pluginId));
  const samples = useSampleDrawings(plugin);

  return plugin && { ...plugin, ...samples };
}

/** The drawings a plugin shows, read from elsewhere for an open pack. */
export function useSampleDrawings(plugin: ListedPlugin | undefined) {
  const samples = useQuery(packSamplesQueryOptions(plugin?.openPack));

  return {
    drawings: samples.data ?? plugin?.drawings ?? {},
    drawingsLoading: samples.isLoading,
  };
}

/** Whether something is open beside the list, which is narrow then. */
export function usePluginPanelOpen() {
  return useChildMatches({
    select: (matches) =>
      matches.some(
        ({ routeId }) =>
          routeId.endsWith('/plugins/$pluginId') ||
          routeId.endsWith('/plugins/upload'),
      ),
  });
}
