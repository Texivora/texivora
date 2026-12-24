import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite-plus';

/** The icon packs in the catalog, by the folder of their plugin. */
const packs = ['lucide', 'simple-icons'];

/** What the Worker imports to read the files under the dev server. */
const moduleId = 'virtual:plugin-files';

/**
 * Copies each icon pack's file, and the license it has to come with, to where
 * Studio serves them, under the plugin's version.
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
      const directory = new URL('./public/plugins/', import.meta.url);
      files = new Map<string, string>(
        packs.flatMap((name) => {
          const manifest = new URL(
            `../../plugins/${name}/package.json`,
            import.meta.url,
          );
          const { version } = JSON.parse(readFileSync(manifest, 'utf8'));

          return [
            [
              `${name}-${version}.json`,
              createRequire(fileURLToPath(manifest)).resolve(
                `@iconify-json/${name}/icons.json`,
              ),
            ],
            [
              `${name}-${version}.license.txt`,
              fileURLToPath(new URL('LICENSE', manifest)),
            ],
          ];
        }),
      );

      mkdirSync(directory, { recursive: true });

      for (const name of readdirSync(directory)) {
        if (!files.has(name)) {
          rmSync(new URL(name, directory));
        }
      }

      for (const [name, source] of files) {
        copyFileSync(source, new URL(name, directory));
      }
    },
    resolveId(id) {
      return id.startsWith(moduleId) ? `\0${id}` : undefined;
    },
    load(id) {
      if (!id.startsWith(`\0${moduleId}`)) {
        return;
      }

      const source = [...files.values()][
        Number(id.slice(`\0${moduleId}/`.length) || Number.NaN)
      ];

      if (source) {
        return `export default ${JSON.stringify(readFileSync(source, 'utf8'))};`;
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
