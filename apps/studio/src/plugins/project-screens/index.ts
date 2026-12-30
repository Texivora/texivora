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
    /** Says when an agent changed the theme, too. */
    themeItem: { props: { href: z.string(), isActive: z.boolean() } },
    themeMenu: { props: { projectId: z.string() } },
    releases: { props: { ...place, appId: z.string() } },
  },
  contributes: ({ sidebar, sidebarItem, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'theme',
      title: 'Theme',
      summary: 'Project theme',
      icon: 'palette',
    }),
    tabs.screens.add({
      key: 'assets',
      title: 'Assets',
      summary: 'Project images',
      icon: 'image',
    }),
    tabs.screens.add({
      key: 'plugins',
      title: 'Plugins',
      summary: 'Project plugins',
      icon: 'puzzle',
    }),
    sidebar.project.add({
      key: 'theme',
      label: 'Theme',
      view: tabLink.link.with({ opens: 'theme', item: own.themeItem }),
    }),
    sidebar.project.add({
      key: 'assets',
      label: 'Assets',
      view: tabLink.link.with({
        opens: 'assets',
        item: sidebarItem.with({ label: 'Assets', icon: 'image' }),
      }),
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
    tabLink.menu.add({
      key: 'themeSplit',
      screens: ['theme'],
      view: own.themeMenu,
    }),
  ],
});
