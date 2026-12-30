import { defineServer, type TableReader } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { pageDetails, type SiteDetails, seo } from './index';
import { sites as sitesTable } from './tables';

const stored = fromDrizzle(sitesTable);

/** What was saved for a site, if anything was. */
async function findSite(sites: TableReader<typeof stored>, appId: string) {
  const [site] = await sites.find({ where: { appId }, limit: 1 });

  return site;
}

const untouched: SiteDetails = {
  title: '',
  description: '',
  icon: null,
  image: null,
  isListed: true,
};

const seoServer = defineServer(seo, {
  tables: { sites: stored },
  queries: {
    site: async ({ tables }, { appId }) => {
      const site = await findSite(tables.sites, appId);

      if (!site) {
        return untouched;
      }

      const { title, description, icon, image, isListed } = site;

      return { title, description, icon, image, isListed };
    },
    head: async ({ tables }, { appId, pages }) => {
      const site = await findSite(tables.sites, appId);

      return {
        ...(site?.title && { title: site.title }),
        ...(site?.description && { description: site.description }),
        ...(site?.icon && { icon: site.icon }),
        ...(site?.image && { image: site.image }),
        ...(site?.isListed === false && { isListed: false }),
        pages: Object.fromEntries(
          pages.map(({ id, values }) => {
            const { title, description, image } = pageDetails.parse(values);

            return [
              id,
              {
                ...(title && { title }),
                ...(description && { description }),
                ...(image && { image }),
              },
            ];
          }),
        ),
      };
    },
  },
  actions: {
    saveSite: async ({ tables, commit }, { appId, details }) => {
      const site = await findSite(tables.sites, appId);

      await commit((tables) => [
        site
          ? tables.sites.update({ id: site.id }, details)
          : tables.sites.insert({ ...details, appId }),
      ]);
    },
  },
});

/** What the backend runs. Every workspace has it, as each site is described. */
export const server = {
  id: 'seo',
  name: 'seo',
  isBuiltIn: true,
  plugin: seo,
  server: seoServer,
  tables: { sites: sitesTable },
};
