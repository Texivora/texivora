import { lucide } from '@texivora/lucide-plugin';
import lucidePackage from '@texivora/lucide-plugin/package.json' with {
  type: 'json',
};
import type { Plugin } from '@texivora/plugin-sdk';
import { simpleIcons } from '@texivora/simple-icons-plugin';
import simpleIconsPackage from '@texivora/simple-icons-plugin/package.json' with {
  type: 'json',
};

export type CatalogEntry = {
  /** Identifies the plugin in every project; its name can change. */
  id: string;
  version: string;
  /** Where Studio serves the file with its icons. */
  file: string;
  /** Where Studio serves the license text those icons have to come with. */
  licenseFile: string;
  /** Where Studio serves the plugin's own icon. */
  iconFile: string;
  /** Where Studio serves only the icons the plugin's page shows. */
  previewFile: string;
  plugin: Plugin<'assets'>;
};

/** The plugins that can be installed. They come with Texivora. */
export const catalog: CatalogEntry[] = [
  {
    id: '83a4a6cf-1069-4214-90ba-68e89505aff6',
    version: lucidePackage.version,
    file: `/plugins/lucide-${lucidePackage.version}.json`,
    licenseFile: `/plugins/lucide-${lucidePackage.version}.license.txt`,
    iconFile: `/plugins/lucide-${lucidePackage.version}.icon.svg`,
    previewFile: `/plugins/lucide-${lucidePackage.version}.preview.json`,
    plugin: lucide,
  },
  {
    id: '0bbe3563-91e6-4680-b38d-94b5b7ce701c',
    version: simpleIconsPackage.version,
    file: `/plugins/simple-icons-${simpleIconsPackage.version}.json`,
    licenseFile: `/plugins/simple-icons-${simpleIconsPackage.version}.license.txt`,
    iconFile: `/plugins/simple-icons-${simpleIconsPackage.version}.icon.svg`,
    previewFile: `/plugins/simple-icons-${simpleIconsPackage.version}.preview.json`,
    plugin: simpleIcons,
  },
];
