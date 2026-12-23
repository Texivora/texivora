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
 * Copies each icon pack's file to where Studio serves it, under the plugin's
 * version. The packs are too large to be part of the Worker's own code.
 */
export function pluginFiles(): Plugin {
  return {
    name: 'texivora:plugin-files',
    config() {
      const directory = new URL('./public/plugins/', import.meta.url);
      const files = new Map<string, string>(
        packs.map((name) => {
          const manifest = new URL(
            `../../plugins/${name}/package.json`,
            import.meta.url,
          );
          const { version } = JSON.parse(readFileSync(manifest, 'utf8'));

          return [
            `${name}-${version}.json`,
            createRequire(fileURLToPath(manifest)).resolve(
              `@iconify-json/${name}/icons.json`,
            ),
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
