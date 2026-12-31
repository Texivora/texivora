import { defineFeaturePlugin } from '@texivora/define-plugin';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string() };

/** The screen of a project's theme. It still uses code of Studio. */
export const themeScreen = defineFeaturePlugin({
  name: 'Theme screen',
  about: {
    description:
      'The screen with the colors, text styles and spacing of a project.',
  },
  uses: { sidebar, sidebarItem: SidebarItem, tabLink, tabs },
  components: {
    screen: { props: place },
    loading: { props: place },
    loadingActions: { props: place },
    /** Says when an agent changed the theme, too. */
    item: { props: { href: z.string(), isActive: z.boolean() } },
    menu: { props: place },
  },
  contributes: ({ sidebar, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'theme',
      title: 'Theme',
      summary: 'Project theme',
      icon: 'palette',
      changesSites: true,
      view: own.screen,
      loading: own.loading,
      loadingActions: own.loadingActions,
    }),
    sidebar.project.add({
      key: 'theme',
      label: 'Theme',
      view: tabLink.link.with({ opens: 'theme', item: own.item }),
    }),
    tabLink.menu.add({ key: 'split', screens: ['theme'], view: own.menu }),
  ],
});
