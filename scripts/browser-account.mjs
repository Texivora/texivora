import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(
  new URL('../apps/studio/package.json', import.meta.url),
);

// Feature tests need an account, not another request against the signup limiter.
// This operates only on the disposable database created by browser.mjs.
// Autosave is off unless asked for, so tests choose when a page is saved.
function browserRuntime() {
  const directory = process.env.BROWSER_TEST_RUN_DIR;

  if (
    !directory ||
    path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) ||
    !path.basename(directory).startsWith('texivora-browser-')
  ) {
    throw new Error(
      'Browser accounts require an isolated browser-test runtime.',
    );
  }

  // Each Playwright worker has its own servers and database; see browser.mjs.
  const workerDirectory = path.join(
    directory,
    String(Number(process.env.TEST_PARALLEL_INDEX ?? 0)),
  );
  const configPath = path.join(workerDirectory, 'studio', 'wrangler.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));

  if (
    config.name !== 'texivora-browser-studio' ||
    config.d1_databases[0].database_id !==
      '00000000-0000-0000-0000-000000000000' ||
    config.d1_databases[0].remote !== false
  ) {
    throw new Error(
      'Browser accounts cannot use a development or remote database.',
    );
  }

  return { workerDirectory, configPath };
}

export async function browserAccount(email, name, { autosave = false } = {}) {
  const { workerDirectory, configPath } = browserRuntime();
  const { getPlatformProxy } = require('wrangler');
  const { hashPassword } = await import(
    pathToFileURL(require.resolve('better-auth/crypto')).href
  );
  const proxy = await getPlatformProxy({
    configPath,
    persist: { path: path.join(workerDirectory, 'state', 'studio', 'v3') },
    remoteBindings: false,
  });
  const id = randomUUID();
  const token = randomUUID();
  const expires = Date.now() + 24 * 60 * 60 * 1000;
  const password = await hashPassword('Local-test-password-123!');

  try {
    await proxy.env.DB.batch([
      proxy.env.DB.prepare(
        'INSERT INTO users (id, name, email) VALUES (?, ?, ?)',
      ).bind(id, name, email),
      proxy.env.DB.prepare(
        'INSERT INTO accounts (id, account_id, provider_id, user_id, password) VALUES (?, ?, ?, ?, ?)',
      ).bind(randomUUID(), id, 'credential', id, password),
      proxy.env.DB.prepare(
        'INSERT INTO sessions (id, token, user_id, expires_at) VALUES (?, ?, ?, ?)',
      ).bind(randomUUID(), token, id, expires),
      proxy.env.DB.prepare(
        'INSERT INTO user_appearance (user_id, autosave) VALUES (?, ?)',
      ).bind(id, autosave ? 1 : 0),
    ]);
  } finally {
    await proxy.dispose();
  }

  const variables = readFileSync(
    path.join(workerDirectory, 'studio', '.dev.vars'),
    'utf8',
  );
  const secret = JSON.parse(
    variables.trim().slice('BETTER_AUTH_SECRET='.length),
  );
  const signature = createHmac('sha256', secret).update(token).digest('base64');

  return encodeURIComponent(`${token}.${signature}`);
}

/** Seed only the disposable test runtime so the waiting UI can be verified. */
export async function browserQuotaPause() {
  const { workerDirectory, configPath } = browserRuntime();
  const { getPlatformProxy } = require('wrangler');
  const proxy = await getPlatformProxy({
    configPath,
    persist: { path: path.join(workerDirectory, 'state', 'studio', 'v3') },
    remoteBindings: false,
  });
  const now = Date.now();

  try {
    await proxy.env.DB.prepare(
      "INSERT INTO provider_budgets (id, remaining, day, checked_at, observed_at) VALUES ('openrouter:free', 0, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET remaining = 0, day = excluded.day, checked_at = excluded.checked_at, observed_at = excluded.observed_at",
    )
      .bind(Math.floor(now / 86400000) * 86400000, now, now)
      .run();
  } finally {
    await proxy.dispose();
  }
}
