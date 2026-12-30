import { useContributions } from '@texivora/plugin-sdk-react';
import { workspace } from '@texivora/workspace-plugin';
import { useAllowedIn } from './project-access';

/** A screen of a site that a plugin adds. */
export type SiteScreen = ReturnType<typeof useAllSiteScreens>[number];

/** The screens that plugins add to every site. */
export function useAllSiteScreens() {
  return useContributions(workspace, 'siteScreens');
}

/** Those that you can use in a project. */
export function useSiteScreens(projectId: string) {
  return useAllowedIn(projectId, useAllSiteScreens());
}
