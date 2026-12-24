import { createPluginRenderer } from '@texivora/plugin-sdk-react';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { PluginFacts } from './facts';
import { PluginGallery } from './gallery';
import { PluginText } from './text';

/** Shows any plugin from what it says about itself, whatever it brings. */
export const { PluginPage, PluginPreview } =
  createPluginRenderer<ProjectPlugin>({
    text: PluginText,
    gallery: PluginGallery,
    facts: PluginFacts,
  });
