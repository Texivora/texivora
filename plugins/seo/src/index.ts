import { core, describedSite, siteHead } from '@texivora/core-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import { siteScreenProps, workspace } from '@texivora/workspace-plugin';
import { z } from 'zod';

const image = z.string().min(1).nullable();

/** What someone chose for a site. Empty text leaves it as the project has it. */
export const siteDetails = z.strictObject({
  title: z.string().trim().max(100, 'Use up to 100 characters.'),
  description: z.string().trim().max(300, 'Use up to 300 characters.'),
  icon: image,
  image,
  isListed: z.boolean(),
});
export type SiteDetails = z.infer<typeof siteDetails>;

const site = z.strictObject({ appId: z.string().min(1) });

/** What browsers, search engines and shared links show of a site. */
export const seo = definePlugin({
  type: 'feature',
  name: 'SEO',
  author: 'Texivora',
  about: {
    description:
      'Gives a site its own title, icon and share image, and decides if search engines can list it.',
  },
  uses: { core, workspace },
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
  },
  contributes: ({ core, workspace }, own) => [
    core.head.add({ key: 'site', describes: own.head }),
    workspace.siteScreens.add({
      key: 'seo',
      needs: own.saveSite,
      title: 'SEO',
      summary: 'Title, icon and share image',
      view: own.siteScreen,
    }),
  ],
});
