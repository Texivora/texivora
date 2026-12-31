import { defineFeaturePlugin } from '@texivora/define-plugin';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string() };

/** The screen of a project's images. It still uses code of Studio. */
export const assetsScreen = defineFeaturePlugin({
  name: 'Assets',
  about: {
    description: 'The library with the images of a project.',
  },
  uses: { sidebar, sidebarItem: SidebarItem, tabLink, tabs },
  components: {
    screen: { props: place },
    loading: { props: place },
    loadingActions: { props: place },
  },
  contributes: ({ sidebar, sidebarItem, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'assets',
      title: 'Assets',
      summary: 'Project images',
      icon: 'image',
      view: own.screen,
      loading: own.loading,
      loadingActions: own.loadingActions,
    }),
    sidebar.project.add({
      key: 'assets',
      label: 'Assets',
      view: tabLink.link.with({
        opens: 'assets',
        item: sidebarItem.with({ label: 'Assets', icon: 'image' }),
      }),
    }),
  ],
});
