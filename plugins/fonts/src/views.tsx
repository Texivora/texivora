import { defineViews } from '@texivora/plugin-sdk-react';
import { fonts } from './index';
import { FontsSection } from './section';

export const views = defineViews(fonts, { section: FontsSection });
