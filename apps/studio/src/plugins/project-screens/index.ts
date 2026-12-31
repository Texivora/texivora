import { defineFeaturePlugin } from '@texivora/define-plugin';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { workspace } from '@texivora/workspace-plugin';
import { z } from 'zod';

const site = {
  projectId: z.string(),
  location: z.string(),
  appId: z.string(),
};

/**
 * The screens of a project that Studio still draws itself. Each goes from here
 * once a plugin brings it.
 */
export const projectScreens = defineFeaturePlugin({
  name: 'Project screens',
  about: {
    description:
      'The screens of a project, such as Publish, Releases and Plugins.',
  },
  uses: { sidebar, sidebarItem: SidebarItem, tabLink, tabs, workspace },
  components: {
    releases: { props: site },
    domains: { props: site },
    redirects: { props: site },
    /** Those that other plugins bring, such as SEO. */
    siteScreens: { props: site },
  },
  contributes: ({ sidebar, sidebarItem, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'plugins',
      title: 'Plugins',
      summary: 'Project plugins',
      icon: 'puzzle',
    }),
    sidebar.project.add({
      key: 'plugins',
      label: 'Plugins',
      view: tabLink.link.with({
        opens: 'plugins',
        item: sidebarItem.with({ label: 'Plugins', icon: 'puzzle' }),
      }),
    }),
    sidebar.app.add({
      key: 'releases',
      label: 'Releases',
      view: own.releases,
    }),
    sidebar.app.add({ key: 'domains', label: 'Domains', view: own.domains }),
    sidebar.app.add({
      key: 'redirects',
      label: 'Redirects',
      view: own.redirects,
    }),
    sidebar.app.add({
      key: 'siteScreens',
      label: 'Screens of the site',
      view: own.siteScreens,
    }),
  ],
});
