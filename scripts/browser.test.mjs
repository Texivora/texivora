import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { browserAccount } from './browser-account.mjs';
import {
  browserOrigins,
  browserWorkerConfig,
  browserWorkers,
  sitesOrigin,
  sitesWorkerConfig,
  studioOrigin,
  websiteOrigin,
} from './browser-config.mjs';
import { findBrowserPort } from './browser-ports.mjs';

const built = {
  main: 'index.js',
  compatibility_date: '2026-11-30',
  compatibility_flags: ['nodejs_compat'],
  assets: { directory: '../client' },
  vars: { BETTER_AUTH_SECRET: 'must-not-copy' },
  d1_databases: [{ database_id: 'production-id', remote: true }],
};

test('browser Workers resolve built assets but reconstruct only local test bindings', () => {
  const root = path.resolve('repository');
  const config = browserWorkerConfig('studio', built, root);
  assert.equal(
    config.main,
    path.join(root, 'apps/studio/dist/server/index.js'),
  );
  assert.equal(
    config.assets.directory,
    path.join(root, 'apps/studio/dist/client'),
  );
  assert.equal(config.vars.BETTER_AUTH_URL, studioOrigin);
  assert.equal(config.vars.BETTER_AUTH_SECRET, undefined);
  assert.equal(
    config.d1_databases[0].database_id,
    '00000000-0000-0000-0000-000000000000',
  );
  assert.equal(config.d1_databases[0].remote, false);
  assert.equal(config.r2_buckets[0].remote, false);
  assert.equal(config.no_bundle, true);
});

test('Website tests get no Studio credentials or storage bindings', () => {
  const config = browserWorkerConfig(
    'website',
    built,
    path.resolve('repository'),
  );
  assert.equal(config.vars, undefined);
  assert.equal(config.d1_databases, undefined);
  assert.equal(config.r2_buckets, undefined);
  assert.equal(new URL(studioOrigin).hostname, 'localhost');
  assert.equal(new URL(websiteOrigin).hostname, 'localhost');
  assert.notEqual(studioOrigin, websiteOrigin);
  assert.throws(() => browserWorkerConfig('production', built, '/repository'));
});

test('the sites Worker shares only Studio test storage', () => {
  const root = path.resolve('repository');
  const sites = sitesWorkerConfig(root);
  const studio = browserWorkerConfig('studio', built, root);
  assert.equal(sites.main, path.join(root, 'apps/sites/src/index.ts'));
  assert.equal(
    sites.d1_databases[0].database_id,
    studio.d1_databases[0].database_id,
  );
  assert.equal(sites.d1_databases[0].remote, false);
  assert.deepEqual(
    sites.r2_buckets,
    studio.r2_buckets.filter((bucket) => bucket.binding === 'SITES'),
  );
  assert.equal(sites.r2_buckets[0].remote, false);
  assert.equal(
    studio.vars.SITES_URL,
    `http://{slug}.localhost:${new URL(sitesOrigin).port}`,
  );
});

test('each worker gets its own servers and Studio settings', () => {
  const first = browserOrigins(0);
  const second = browserOrigins(1);
  const ports = [first, second].flatMap((origins) =>
    Object.values(origins).map((origin) => new URL(origin).port),
  );
  assert.equal(new Set(ports).size, 6);
  assert.equal(first.studio, studioOrigin);

  const studio = browserWorkerConfig(
    'studio',
    built,
    path.resolve('repository'),
    second,
  );
  assert.equal(studio.vars.BETTER_AUTH_URL, second.studio);
  assert.equal(
    studio.vars.SITES_URL,
    `http://{slug}.localhost:${new URL(second.sites).port}`,
  );
});

test('a run skips ports that another server is using', async () => {
  const other = createServer().listen(0, '127.0.0.1');
  await once(other, 'listening');
  const busy = other.address().port;
  const free = await findBrowserPort(2);
  const picks = [busy, busy - 10, free];

  try {
    assert.equal(await findBrowserPort(2, () => picks.shift()), free);
    assert.equal(picks.length, 0);
  } finally {
    other.close();
  }
});

test('the worker count is a small whole number', () => {
  const previous = process.env.BROWSER_WORKERS;

  try {
    delete process.env.BROWSER_WORKERS;
    assert.equal(browserWorkers(), 2);
    process.env.BROWSER_WORKERS = '3';
    assert.equal(browserWorkers(), 3);

    for (const invalid of ['0', '1.5', '9', 'many']) {
      process.env.BROWSER_WORKERS = invalid;
      assert.throws(() => browserWorkers());
    }
  } finally {
    if (previous === undefined) {
      delete process.env.BROWSER_WORKERS;
    } else {
      process.env.BROWSER_WORKERS = previous;
    }
  }
});

test('browser account fixtures reject a runtime outside the disposable test directory', async () => {
  const previous = process.env.BROWSER_TEST_RUN_DIR;
  process.env.BROWSER_TEST_RUN_DIR = path.resolve('apps/studio');

  try {
    await assert.rejects(
      browserAccount('fixture@example.test', 'Fixture'),
      /isolated browser-test runtime/,
    );
  } finally {
    if (previous === undefined) {
      delete process.env.BROWSER_TEST_RUN_DIR;
    } else {
      process.env.BROWSER_TEST_RUN_DIR = previous;
    }
  }
});
