import { defineFeaturePlugin } from '@texivora/define-plugin';
import { contentProps, sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const place = { projectId: z.string() };

/**
 * The screen for people who change what a site says and shows, and not how it
 * looks. It still uses code of Studio.
 */
export const contentScreen = defineFeaturePlugin({
  name: 'Content',
  about: {
    description:
      'Changes the words and images of pages in a form, without the design.',
  },
  uses: { sidebar, sidebarItem: SidebarItem, SidebarNote, tabLink, tabs },
  components: {
    screen: { props: place },
    loading: { props: place },
    /** The pages in the sidebar of someone who doesn't design them. */
    pages: { props: contentProps },
    /** Only for those who can change what pages say. */
    item: { props: { href: z.string(), isActive: z.boolean() } },
  },
  contributes: ({ sidebar, tabLink, tabs }, own) => [
    tabs.screens.add({
      key: 'content',
      title: 'Content',
      summary: 'Words and images of pages',
      icon: 'text',
      changesSites: true,
      view: own.screen,
      loading: own.loading,
    }),
    sidebar.project.add({
      key: 'content',
      label: 'Content',
      view: tabLink.link.with({ opens: 'content', item: own.item }),
    }),
    sidebar.content.add({ key: 'pages', label: 'Pages', view: own.pages }),
  ],
});
