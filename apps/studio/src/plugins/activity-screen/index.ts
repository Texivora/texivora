import { defineFeaturePlugin } from '@texivora/define-plugin';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string() };

/** The screen with what changed in a project, by whom. */
export const activityScreen = defineFeaturePlugin({
  name: 'Activity',
  about: {
    description:
      'Shows what people and agents changed in a project, and recovers how it was.',
  },
  uses: { sidebar, sidebarItem: SidebarItem, tabLink, tabs },
  components: {
    screen: { props: place },
    loading: { props: place },
    /** Only for those who can change something in the project. */
    item: { props: { href: z.string(), isActive: z.boolean() } },
  },
  contributes: ({ sidebar, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'activity',
      title: 'Activity',
      summary: 'What changed in the project',
      icon: 'clock',
      view: own.screen,
      loading: own.loading,
    }),
    sidebar.project.add({
      key: 'activity',
      label: 'Activity',
      view: tabLink.link.with({ opens: 'activity', item: own.item }),
    }),
  ],
});
