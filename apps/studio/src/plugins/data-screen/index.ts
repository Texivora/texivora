import { defineFeaturePlugin } from '@texivora/define-plugin';
import { backendProps, contentProps, sidebar } from '@texivora/sidebar-plugin';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupHeader,
  SidebarGroupTrigger,
  SidebarItem,
  SidebarNote,
} from '@texivora/sidebar-ui-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string() };

/**
 * The collections of a project, in the sidebar and on the Data screen. It still
 * uses code of Studio.
 */
export const dataScreen = defineFeaturePlugin({
  name: 'Data',
  about: {
    description: 'The screen with collections, items, queries and variables.',
  },
  uses: {
    sidebar,
    tabs,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupHeader,
    SidebarGroupTrigger,
    SidebarItem,
    SidebarNote,
  },
  components: {
    screen: { props: place },
    loading: {},
    loadingActions: {},
    collections: { props: backendProps },
    /** The same for someone who only changes the items in them. */
    links: { props: contentProps },
  },
  contributes: ({ sidebar, tabs }, own) => [
    tabs.screens.add({
      key: 'data',
      title: 'Data',
      summary: 'Project collections',
      icon: 'table',
      changesSites: true,
      view: own.screen,
      loading: own.loading(),
      loadingActions: own.loadingActions(),
    }),
    sidebar.backend.add({
      key: 'collections',
      label: 'Collections',
      view: own.collections,
    }),
    sidebar.content.add({
      key: 'collections',
      label: 'Collections',
      view: own.links,
    }),
  ],
});
