import { defineViews } from '@texivora/plugin-sdk-react';
import { fonts } from './index';
import { FontsLoading, FontsSection } from './section';

export const views = defineViews(fonts, {
  section: FontsSection,
  loading: FontsLoading,
});
