import { useQuery } from '@tanstack/react-query';
import type { contributionsTo, FeaturePlugin } from '@texivora/plugin-sdk';
import { useContributions } from '@texivora/plugin-sdk-react';
import { workspace } from '@texivora/workspace-plugin';
import { actionNameOf } from '../../../../lib/plugins';
import { applicationQueryOptions } from '../../-utils/queries';

/** A screen of a site that a plugin adds. */
export type SiteScreen = ReturnType<
  typeof contributionsTo<typeof workspace, 'siteScreens'>
>[number] & { id: string; plugin: FeaturePlugin };

/** The screens that plugins add to every site. */
export function useAllSiteScreens(): SiteScreen[] {
  return useContributions(workspace, 'siteScreens');
}

/** Those that you can use in a project. */
export function useSiteScreens(projectId: string) {
  const screens = useAllSiteScreens();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find(({ id }) => id === projectId);

  return screens.filter(
    ({ plugin, needs }) =>
      project &&
      (!needs || project.actions.includes(actionNameOf(plugin, needs))),
  );
}
