import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  browserWorkerConfig,
  sitesWorkerConfig,
  studioOrigin,
  websiteOrigin,
} from './browser-config.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pnpm = process.env.npm_execpath;

if (!pnpm) {
  throw new Error('Run browser tests with pnpm test:e2e.');
}

const environment = {
  ...process.env,
  VITE_STUDIO_URL: studioOrigin,
  VITE_WEBSITE_URL: websiteOrigin,
  WRANGLER_SEND_METRICS: 'false',
};
delete environment.CLOUDFLARE_ENV;

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: environment,
    stdio: 'inherit',
  });

  if (result.error || result.status !== 0) {
    throw new Error(
      `Browser setup failed: ${command} exited with ${result.status ?? result.error?.code}.`,
    );
  }
}

const temporaryRoot = path.resolve(os.tmpdir());
const directory = mkdtempSync(path.join(temporaryRoot, 'texivora-browser-'));
environment.BROWSER_TEST_RUN_DIR = directory;

try {
  run('docker', ['compose', 'up', '-d', '--wait', 'mailpit']);

  for (const app of ['studio', 'website']) {
    const builtPath = path.join(
      root,
      'apps',
      app,
      'dist',
      'server',
      'wrangler.json',
    );

    if (
      !process.env.CI ||
      process.env.BROWSER_REUSE_BUILD !== 'true' ||
      !existsSync(builtPath)
    ) {
      run(process.execPath, [pnpm, '--filter', `@texivora/${app}`, 'build']);
    }

    const target = path.join(directory, app);
    mkdirSync(target, { recursive: true });
    writeFileSync(
      path.join(target, 'wrangler.json'),
      JSON.stringify(
        browserWorkerConfig(
          app,
          JSON.parse(readFileSync(builtPath, 'utf8')),
          root,
        ),
      ),
    );

    if (app === 'studio') {
      writeFileSync(
        path.join(target, '.dev.vars'),
        `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"\n`,
      );
      run(process.execPath, [
        path.join(
          root,
          'apps',
          app,
          'node_modules',
          'wrangler',
          'bin',
          'wrangler.js',
        ),
        'd1',
        'migrations',
        'apply',
        'DB',
        '--config',
        path.join(target, 'wrangler.json'),
        '--local',
        '--persist-to',
        path.join(directory, 'state', app),
        '--force',
      ]);
    }
  }

  mkdirSync(path.join(directory, 'sites'), { recursive: true });
  writeFileSync(
    path.join(directory, 'sites', 'wrangler.json'),
    JSON.stringify(sitesWorkerConfig(root)),
  );

  const result = spawnSync(
    process.execPath,
    [pnpm, 'exec', 'playwright', 'test', ...process.argv.slice(2)],
    { cwd: root, env: environment, stdio: 'inherit' },
  );
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  const logs = path.join(directory, 'logs');

  if (existsSync(logs)) {
    cpSync(logs, path.join(root, 'test-results', 'servers'), {
      recursive: true,
    });
  }

  // Only delete this run's direct child of the OS temporary directory.
  const relative = path.relative(temporaryRoot, path.resolve(directory));

  if (
    relative.startsWith('texivora-browser-') &&
    !relative.includes(path.sep)
  ) {
    rmSync(directory, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  }
}
