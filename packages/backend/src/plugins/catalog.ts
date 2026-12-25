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
  /** Where its content comes from, so it is not added to a workspace too. */
  origin: string;
  /** Where Studio serves the file with its icons. */
  file: string;
  /** Where Studio serves the license text those icons have to come with. */
  licenseFile: string;
  /** Where Studio serves the plugin's own icon, if it has one. */
  iconFile?: string;
  /** Where Studio serves the icons of the places it links to, by their name. */
  sourceIconFiles: Record<string, string>;
  /** Where Studio serves only the icons the plugin's page shows. */
  previewFile: string;
  plugin: Plugin<'assets'>;
};

function extensionOf(file: string) {
  return file.slice(file.lastIndexOf('.'));
}

/** A plugin with the files Studio serves for it, named after its folder. */
function entry(
  id: string,
  folder: string,
  version: string,
  plugin: Plugin<'assets'>,
): CatalogEntry {
  const path = `/plugins/${folder}-${version}`;
  const { icon, sources = {} } = plugin.about ?? {};

  return {
    id,
    version,
    origin: `iconify:${folder}`,
    file: `${path}.json`,
    licenseFile: `${path}.license.txt`,
    ...(icon && {
      iconFile: `${path}.icon${extensionOf(icon)}`,
    }),
    sourceIconFiles: Object.fromEntries(
      Object.entries(sources).flatMap(([name, source]) =>
        source.icon
          ? [[name, `${path}.source-${name}${extensionOf(source.icon)}`]]
          : [],
      ),
    ),
    previewFile: `${path}.preview.json`,
    plugin,
  };
}

/** The plugins that can be installed. They come with Texivora. */
export const catalog: CatalogEntry[] = [
  entry(
    '83a4a6cf-1069-4214-90ba-68e89505aff6',
    'lucide',
    lucidePackage.version,
    lucide,
  ),
  entry(
    '0bbe3563-91e6-4680-b38d-94b5b7ce701c',
    'simple-icons',
    simpleIconsPackage.version,
    simpleIcons,
  ),
];
