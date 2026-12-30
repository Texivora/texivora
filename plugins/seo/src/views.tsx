import { defineViews } from '@texivora/plugin-sdk-react';
import { seo } from './index';
import { PageSettings } from './page-settings';
import { SiteScreen } from './site-screen';

export const views = defineViews(seo, {
  siteScreen: SiteScreen,
  pageSettings: PageSettings,
});
