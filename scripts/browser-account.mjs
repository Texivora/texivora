import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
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

// Studio's own server has the same database open in another process, so a write
// can fail while that one is busy. A failed connection is not reused.
const databaseAttempts = 3;

/**
 * Runs a write on the disposable database, and again if it fails. The write
 * must leave the same rows however often it runs.
 */
async function writeDatabase(write) {
  const { workerDirectory, configPath } = browserRuntime();
  const { getPlatformProxy } = require('wrangler');

  for (let attempt = 1; ; attempt += 1) {
    const proxy = await getPlatformProxy({
      configPath,
      persist: { path: path.join(workerDirectory, 'state', 'studio', 'v3') },
      remoteBindings: false,
    });

    try {
      await write(proxy.env.DB);

      return;
    } catch (error) {
      if (attempt === databaseAttempts) {
        throw error;
      }
    } finally {
      await proxy.dispose();
    }

    await setTimeout(attempt * 250);
  }
}

export async function browserAccount(email, name, { autosave = false } = {}) {
  const { workerDirectory } = browserRuntime();
  const { hashPassword } = await import(
    pathToFileURL(require.resolve('better-auth/crypto')).href
  );
  const id = randomUUID();
  const accountId = randomUUID();
  const sessionId = randomUUID();
  const token = randomUUID();
  const expires = Date.now() + 24 * 60 * 60 * 1000;
  const password = await hashPassword('Local-test-password-123!');

  // Only this account's own rows can already be there, from an attempt that
  // was saved but reported as failed. Another account's email still fails.
  await writeDatabase((db) =>
    db.batch([
      db
        .prepare(
          'INSERT INTO users (id, name, email) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING',
        )
        .bind(id, name, email),
      db
        .prepare(
          'INSERT INTO accounts (id, account_id, provider_id, user_id, password) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
        )
        .bind(accountId, id, 'credential', id, password),
      db
        .prepare(
          'INSERT INTO sessions (id, token, user_id, expires_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
        )
        .bind(sessionId, token, id, expires),
      db
        .prepare(
          'INSERT INTO user_appearance (user_id, autosave) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING',
        )
        .bind(id, autosave ? 1 : 0),
    ]),
  );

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

/** Puts a claimed domain in a state only the scheduled checks can give it. */
export async function browserDomain(domain, status, missingSince = null) {
  await writeDatabase((db) =>
    db
      .prepare(
        'UPDATE site_domains SET status = ?, missing_since = ? WHERE domain = ?',
      )
      .bind(status, missingSince, domain)
      .run(),
  );
}

/** Seed only the disposable test runtime so the waiting UI can be verified. */
export async function browserQuotaPause() {
  const now = Date.now();

  await writeDatabase((db) =>
    db
      .prepare(
        "INSERT INTO provider_budgets (id, remaining, day, checked_at, observed_at) VALUES ('openrouter:free', 0, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET remaining = 0, day = excluded.day, checked_at = excluded.checked_at, observed_at = excluded.observed_at",
      )
      .bind(Math.floor(now / 86400000) * 86400000, now, now)
      .run(),
  );
}
