import { definePlugin } from '@texivora/plugin-sdk';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string(), location: z.string() };

/**
 * The screens of a project that Studio still draws itself. Each goes from here
 * once a plugin brings it.
 */
export const projectScreens = definePlugin({
  type: 'feature',
  name: 'Project screens',
  author: 'Texivora',
  uses: { sidebar, sidebarItem: SidebarItem, tabLink, tabs },
  components: {
    releases: { props: { ...place, appId: z.string() } },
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
      // They are beside it, and it is called that for who can't publish.
      keywords: ['Domains', 'Redirects'],
      view: own.releases,
    }),
  ],
});
