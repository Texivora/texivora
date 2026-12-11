import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite-plus';

/**
 * Applies committed D1 migrations to the local database when the dev server
 * starts and whenever a migration file appears, for example after switching
 * branches. Without this, the running app reads columns that the local
 * database does not have yet, and every such read fails.
 */
export function localMigrations(): Plugin {
  return {
    name: 'texivora:local-migrations',
    apply: 'serve',
    async configureServer(server) {
      const root = server.config.root;
      const directory = resolve(root, '../../packages/database/d1-migrations');
      const log = server.config.logger;
      // Wrangler's own entry point, so that no shell or package manager is
      // needed to run it.
      const manifest = createRequire(resolve(root, 'package.json')).resolve(
        'wrangler/package.json',
      );
      const wrangler = resolve(dirname(manifest), 'bin/wrangler.js');

      // Runs one apply at a time; files that arrive together share a run.
      let running = Promise.resolve();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const apply = () =>
        new Promise<void>((done) => {
          execFile(
            process.execPath,
            // --local is explicit so that a changed default can never migrate a
            // remote database.
            [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local'],
            { cwd: root, env: { ...process.env, CI: 'true' } },
            (error, stdout) => {
              if (error) {
                log.error(
                  `Local D1 migrations failed. Run pnpm --filter @texivora/database db:migrate to see why.\n${error.message}`,
                );
              } else if (!stdout.includes('No migrations to apply')) {
                log.info('Applied new local D1 migrations.');
              }

              done();
            },
          );
        });

      const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          running = running.then(apply);
        }, 300);
      };

      server.watcher.add(directory);
      server.watcher.on('add', (path) => {
        if (path.startsWith(directory) && path.endsWith('.sql')) {
          schedule();
        }
      });

      running = apply();
      await running;
    },
  };
}
