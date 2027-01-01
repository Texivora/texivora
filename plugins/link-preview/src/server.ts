import { core } from '@texivora/core-plugin';
import { defineServer } from '@texivora/plugin-sdk';
import { readDetails } from './details';
import { linkPreview } from './index';

/** How many icons are tried, as some of a page can be gone. */
const maximumTries = 3;

const linkPreviewServer = defineServer(linkPreview, {
  actions: {},
  queries: {
    details: async ({ use }, { question }) => {
      const { query } = use(core);
      const { address, html } = await query('webPage', { address: question });
      const { images, icons, ...texts } = readDetails(html, address);

      /** The first one that the project can have. */
      async function imageOf(addresses: readonly string[]) {
        for (const from of addresses.slice(0, maximumTries)) {
          try {
            return (await query('webImage', { address: from })).image;
          } catch {
            // The rest of the preview still says enough.
          }
        }

        return undefined;
      }

      const [image, icon] = await Promise.all([
        imageOf(images),
        imageOf(icons),
      ]);

      return {
        site: texts.site,
        ...(texts.title && { title: texts.title }),
        ...(texts.description && { description: texts.description }),
        ...(image && { image }),
        ...(icon && { icon }),
      };
    },
  },
});

/** What the backend runs. Every project has it, as it keeps nothing. */
export const server = {
  id: 'link-preview',
  name: 'linkPreview',
  isBuiltIn: true,
  plugin: linkPreview,
  server: linkPreviewServer,
  tables: {},
};
