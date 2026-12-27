import { createPluginRenderer } from '@texivora/plugin-sdk-react';
import type { ListedPlugin } from '../../../-utils/plugins';
import { PluginFacts } from './facts';
import { PluginGallery } from './gallery';
import { PluginSourceLink } from './source-link';
import { PluginText } from './text';

/** Shows any plugin from what it says about itself, whatever it brings. */
export const { PluginPage, PluginPreview, PluginSources } =
  createPluginRenderer<ListedPlugin>({
    text: PluginText,
    gallery: PluginGallery,
    facts: PluginFacts,
    source: PluginSourceLink,
  });
