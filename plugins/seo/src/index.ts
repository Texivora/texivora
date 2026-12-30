import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { core, describedSite, siteHead } from '@texivora/core-plugin';
import { editor, pageSettingsProps } from '@texivora/editor-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import * as settingsUi from '@texivora/settings-ui-plugin';
import { siteScreenProps, workspace } from '@texivora/workspace-plugin';
import { z } from 'zod';

const image = z.string().min(1).nullable();

/** What someone chose for a site. Empty text leaves it as the project has it. */
export const siteDetails = z.strictObject({
  title: z.string().trim().max(100, 'Use up to 100 characters.'),
  description: z.string().trim().max(300, 'Use up to 300 characters.'),
  icon: image.meta({
    description: 'The ID of an image. A square one is best.',
  }),
  image: image.meta({
    title: 'Share image',
    description: 'The ID of the image that goes with links to the site.',
  }),
  isListed: z.boolean().meta({ title: 'Show in search engines' }),
});
export type SiteDetails = z.infer<typeof siteDetails>;

/** What someone chose for one page, in place of what its site shows. */
export const pageDetails = z.strictObject({
  title: z.string().trim().max(100).optional().meta({
    title: 'Search title',
    description: 'What the page is called in browser tabs and search results.',
  }),
  description: z.string().trim().max(300).optional().meta({
    title: 'Search description',
    description: 'A sentence for search results.',
  }),
  image: z.string().max(100).optional().meta({
    title: 'Share image',
    description: 'The ID of the image that goes with links to the page.',
  }),
});

const site = z.strictObject({
  appId: z.string().min(1).meta({ title: 'App' }),
});

/** What browsers, search engines and shared links show of a site. */
export const seo = definePlugin({
  type: 'feature',
  name: 'SEO',
  author: 'Texivora',
  about: {
    description:
      'Gives a site and its pages their own title and share image, and decides if search engines can list them.',
  },
  uses: { core, editor, workspace, ...actionRowUi, ...settingsUi },
  queries: {
    site: {
      label: 'See how a site shows elsewhere',
      input: site,
      output: siteDetails,
    },
    head: {
      label: 'Describe a site',
      input: describedSite,
      output: siteHead,
      internal: true,
    },
  },
  actions: {
    saveSite: {
      label: 'Change how a site shows elsewhere',
      input: site.extend({ details: siteDetails }),
    },
  },
  components: {
    siteScreen: { props: siteScreenProps },
    pageSettings: { props: pageSettingsProps },
  },
  contributes: ({ core, editor, workspace }, own) => [
    core.head.add({ key: 'site', describes: own.head }),
    workspace.siteScreens.add({
      key: 'seo',
      needs: own.saveSite,
      title: 'SEO',
      summary: 'Title, icon and share image',
      icon: 'search',
      view: own.siteScreen,
    }),
    editor.pageSettings.add({
      key: 'page',
      title: 'Search and sharing',
      values: pageDetails,
      images: ['image'],
      view: own.pageSettings,
    }),
  ],
});
