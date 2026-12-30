import { useQuery } from '@tanstack/react-query';
import { useContributions } from '@texivora/plugin-sdk-react';
import { workspace } from '@texivora/workspace-plugin';
import { actionNameOf } from '../../../../lib/plugins';
import { applicationQueryOptions } from '../../-utils/queries';

/** A screen of a site that a plugin adds. */
export type SiteScreen = ReturnType<typeof useAllSiteScreens>[number];

/** The screens that plugins add to every site. */
export function useAllSiteScreens() {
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
