import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sitesOrigin, studioOrigin, websiteOrigin } from './browser-config.mjs';

const app = process.argv[2];
const runDirectory = process.env.BROWSER_TEST_RUN_DIR;

if (!runDirectory || !['studio', 'website', 'sites'].includes(app)) {
  throw new Error('Start browser servers through pnpm test:e2e.');
}

const root = fileURLToPath(new URL('../', import.meta.url));
const origins = {
  studio: studioOrigin,
  website: websiteOrigin,
  sites: sitesOrigin,
};
// The sites Worker reads the releases Studio writes.
const state = app === 'sites' ? 'studio' : app;
const config = path.join(runDirectory, app, 'wrangler.json');
mkdirSync(path.join(runDirectory, 'logs'), { recursive: true });
const log = createWriteStream(path.join(runDirectory, 'logs', `${app}.log`));
const server = spawn(
  process.execPath,
  [
    path.join(
      root,
      'apps',
      app,
      'node_modules',
      'wrangler',
      'bin',
      'wrangler.js',
    ),
    'dev',
    '--config',
    config,
    '--local',
    '--ip',
    '127.0.0.1',
    '--port',
    new URL(origins[app]).port,
    '--inspector-port',
    '0',
    '--persist-to',
    path.join(runDirectory, 'state', state),
    '--log-level',
    'warn',
    '--no-live-reload',
  ],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
);
server.stdout.on('data', (data) => {
  process.stdout.write(data);
  log.write(data);
});
server.stderr.on('data', (data) => {
  process.stderr.write(data);
  log.write(data);
});
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on('close', (code) => {
  log.end();
  process.exitCode = code ?? 1;
});
process.on('SIGTERM', () => server.kill('SIGTERM'));
process.on('SIGINT', () => server.kill('SIGINT'));
