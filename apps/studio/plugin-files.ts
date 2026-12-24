import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  describePlugin,
  type Plugin as StudioPlugin,
} from '@texivora/plugin-sdk';
import type { Plugin } from 'vite-plus';
import { iconSubset } from '../../packages/icons/src/preview';
import { lucide } from '../../plugins/lucide/src/index';
import { simpleIcons } from '../../plugins/simple-icons/src/index';

/** The icon packs in the catalog, by the folder of their plugin. */
const packs = { lucide, 'simple-icons': simpleIcons };

/** What the Worker imports to read the files under the dev server. */
const moduleId = 'virtual:plugin-files';

/** The names of the icons a plugin shows on its own page. */
function shownIcons(plugin: StudioPlugin) {
  return describePlugin(plugin).sections.flatMap((section) =>
    section.type === 'gallery' ? section.items.map(({ icon }) => icon) : [],
  );
}

/** The files Studio serves for a pack, by name, under the plugin's version. */
function packFiles(name: string, plugin: StudioPlugin) {
  const manifest = new URL(
    `../../plugins/${name}/package.json`,
    import.meta.url,
  );
  const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
  const { resolve } = createRequire(fileURLToPath(manifest));
  const icons = readFileSync(
    resolve(`@iconify-json/${name}/icons.json`),
    'utf8',
  );
  const preview = iconSubset(JSON.parse(icons), shownIcons(plugin));

  return [
    [`${name}-${version}.json`, icons],
    [`${name}-${version}.preview.json`, JSON.stringify(preview)],
    [
      `${name}-${version}.license.txt`,
      readFileSync(new URL('LICENSE', manifest), 'utf8'),
    ],
    [
      `${name}-${version}.icon.svg`,
      readFileSync(resolve(plugin.about?.icon ?? './icon.svg'), 'utf8'),
    ],
  ] as const;
}

/**
 * Writes each icon pack's file, the few icons its page shows, the license they
 * have to come with, and the pack's own icon, to where Studio serves them.
 * The packs are too large to be part of the Worker's own code, except under the
 * dev server, whose asset binding only finds pages.
 */
export function pluginFiles(): Plugin {
  let files = new Map<string, string>();
  let serving = false;

  return {
    name: 'texivora:plugin-files',
    config(_config, { command }) {
      serving = command === 'serve';
      files = new Map(
        Object.entries(packs).flatMap(([name, plugin]) =>
          packFiles(name, plugin),
        ),
      );
      const directory = new URL('./public/plugins/', import.meta.url);
      mkdirSync(directory, { recursive: true });

      for (const name of readdirSync(directory)) {
        if (!files.has(name)) {
          rmSync(new URL(name, directory));
        }
      }

      for (const [name, text] of files) {
        writeFileSync(new URL(name, directory), text);
      }
    },
    resolveId(id) {
      return id.startsWith(moduleId) ? `\0${id}` : undefined;
    },
    load(id) {
      if (!id.startsWith(`\0${moduleId}`)) {
        return;
      }

      const text = [...files.values()][
        Number(id.slice(`\0${moduleId}/`.length) || Number.NaN)
      ];

      if (text !== undefined) {
        return `export default ${JSON.stringify(text)};`;
      }

      const readers = [...files.keys()].map(
        // By number: a file's extension would decide how it is loaded.
        (name, index) =>
          `${JSON.stringify(`/plugins/${name}`)}: () => import(${JSON.stringify(`${moduleId}/${index}`)}).then((file) => file.default)`,
      );

      return `export const pluginFiles = ${serving ? `{ ${readers.join(', ')} }` : 'undefined'};`;
    },
  };
}
