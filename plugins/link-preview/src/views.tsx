import { defineViews } from '@texivora/plugin-sdk-react';
import { linkPreview } from './index';
import { LinkPartPicker } from './link-part-picker';

export const views = defineViews(linkPreview, { picker: LinkPartPicker });
