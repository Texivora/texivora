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
  browserOrigins,
  browserWorkerConfig,
  browserWorkers,
  sitesWorkerConfig,
} from './browser-config.mjs';
import { findBrowserPort } from './browser-ports.mjs';
import { takeTurn } from './turn.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pnpm = process.env.npm_execpath;

if (!pnpm) {
  throw new Error('Run browser tests with pnpm test:e2e.');
}

await takeTurn('browser tests');

// Reused builds already contain the addresses they were built for.
if (process.env.BROWSER_REUSE_BUILD !== 'true') {
  process.env.BROWSER_PORT ??= String(await findBrowserPort(browserWorkers()));
}

const first = browserOrigins();
const environment = {
  ...process.env,
  VITE_STUDIO_URL: first.studio,
  VITE_WEBSITE_URL: first.website,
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
  const wrangler = path.join(
    root,
    'apps',
    'studio',
    'node_modules',
    'wrangler',
    'bin',
    'wrangler.js',
  );
  const built = {};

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

    built[app] = JSON.parse(readFileSync(builtPath, 'utf8'));
  }

  // Each worker gets its own servers and database under <run>/<index>, so its
  // tests never wait on another worker's writes or rate limits.
  for (let index = 0; index < browserWorkers(); index += 1) {
    const workerDirectory = path.join(directory, String(index));
    const origins = browserOrigins(index);

    for (const app of ['studio', 'website']) {
      const target = path.join(workerDirectory, app);
      mkdirSync(target, { recursive: true });
      writeFileSync(
        path.join(target, 'wrangler.json'),
        JSON.stringify(browserWorkerConfig(app, built[app], root, origins)),
      );
    }

    writeFileSync(
      path.join(workerDirectory, 'studio', '.dev.vars'),
      `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"\n`,
    );
    mkdirSync(path.join(workerDirectory, 'sites'), { recursive: true });
    writeFileSync(
      path.join(workerDirectory, 'sites', 'wrangler.json'),
      JSON.stringify(sitesWorkerConfig(root)),
    );

    const state = path.join(workerDirectory, 'state', 'studio');

    // Migrations run once; the other workers start from a copy.
    if (index === 0) {
      run(process.execPath, [
        wrangler,
        'd1',
        'migrations',
        'apply',
        'DB',
        '--config',
        path.join(workerDirectory, 'studio', 'wrangler.json'),
        '--local',
        '--persist-to',
        state,
        '--force',
      ]);
    } else {
      cpSync(path.join(directory, '0', 'state', 'studio'), state, {
        recursive: true,
      });
    }
  }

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
