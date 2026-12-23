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

/**
 * Copies each icon pack's file, and the license it has to come with, to where
 * Studio serves them, under the plugin's version. The packs are too large to be part of the Worker's own code.
 */
export function pluginFiles(): Plugin {
  return {
    name: 'texivora:plugin-files',
    config() {
      const directory = new URL('./public/plugins/', import.meta.url);
      const files = new Map<string, string>(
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
  };
}
