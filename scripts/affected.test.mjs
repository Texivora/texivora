import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  announcedApps,
  isReleaseMetadataOnly,
  isStackedLayer,
  resolveAffected,
  reusesTestedMerge,
  testedApps,
} from './affected.mjs';

const workspace = [
  {
    directory: 'apps/studio',
    name: '@texivora/studio',
    dependencies: ['@texivora/database', '@texivora/ui'],
  },
  {
    directory: 'apps/website',
    name: '@texivora/website',
    dependencies: ['@texivora/ui'],
  },
  {
    directory: 'apps/sites',
    name: '@texivora/sites',
    dependencies: ['@texivora/database'],
  },
  {
    directory: 'packages/database',
    name: '@texivora/database',
    dependencies: [],
  },
  { directory: 'packages/ui', name: '@texivora/ui', dependencies: [] },
];
const all = workspace.map(({ name }) => name);

const cases = [
  [
    'release notes',
    ['.changeset/config.json', '.changeset/small-change.md'],
    [],
    [],
    [],
  ],
  ['docs only', ['docs/roadmap.md', 'README.md'], [], [], []],
  [
    'one app',
    ['apps/website/src/router.tsx'],
    ['@texivora/website'],
    ['website'],
    ['website'],
  ],
  [
    'package used by one app',
    ['packages/database/src/schema.ts'],
    ['@texivora/studio', '@texivora/sites', '@texivora/database'],
    ['studio', 'website'],
    ['studio', 'sites'],
  ],
  [
    'package used by both apps',
    ['packages/ui/src/a.ts'],
    ['@texivora/studio', '@texivora/website', '@texivora/ui'],
    ['studio', 'website'],
    ['studio', 'website'],
  ],
  [
    'app tests never deploy',
    ['apps/studio/test/a.test.ts'],
    ['@texivora/studio'],
    ['studio', 'website'],
    [],
  ],
  [
    'sites worker, tested through Studio and the website',
    ['apps/sites/src/serve.ts'],
    ['@texivora/sites'],
    ['studio', 'website'],
    ['sites'],
  ],
  ['browser test', ['tests/e2e/website.spec.ts'], [], ['website'], []],
  ['workflow', ['.github/workflows/ci.yml'], all, ['studio', 'website'], []],
  ['unrelated workflow', ['.github/workflows/pullfrog.yml'], [], [], []],
  [
    'lockfile',
    ['pnpm-lock.yaml'],
    all,
    ['studio', 'website'],
    ['studio', 'sites', 'website'],
  ],
  [
    'unknown base',
    undefined,
    all,
    ['studio', 'website'],
    ['studio', 'sites', 'website'],
  ],
];

for (const [name, files, packages, e2e, deploy] of cases) {
  test(name, () => {
    assert.deepEqual(resolveAffected(files, workspace), {
      packages,
      e2e,
      deploy,
    });
  });
}

test('only release metadata can reuse an already validated runtime', () => {
  const file = 'apps/studio/package.json';
  const before = {
    name: '@texivora/studio',
    version: '0.1.0',
    scripts: { build: 'vp build' },
    dependencies: { react: '19.3.1' },
  };
  const after = { ...before, version: '0.2.0' };
  const classify = (files, value = after) =>
    isReleaseMetadataOnly(
      files,
      workspace,
      (path) => (path === file ? JSON.stringify(before) : 'same lockfile'),
      (path) => (path === file ? JSON.stringify(value) : 'same lockfile'),
    );
  assert.equal(
    classify([file, 'apps/studio/CHANGELOG.md', '.changeset/consumed.md']),
    true,
  );
  assert.equal(classify([file, 'pnpm-lock.yaml']), true);
  assert.equal(classify([]), true);
  assert.equal(classify(undefined), false);
  assert.equal(
    classify([file], { ...after, scripts: { build: 'changed' } }),
    false,
  );
  assert.equal(
    classify([file], { ...after, dependencies: { react: '20.0.0' } }),
    false,
  );
  assert.equal(classify([file], { ...after, version: 'invalid' }), false);

  for (const path of [
    'apps/studio/src/router.tsx',
    '.github/workflows/ci.yml',
    '.changeset/config.json',
    'package.json',
    'apps/unknown/package.json',
  ]) {
    assert.equal(classify([file, path]), false);
  }

  assert.equal(
    isReleaseMetadataOnly(
      ['pnpm-lock.yaml'],
      workspace,
      () => 'old',
      () => 'new',
    ),
    false,
  );
  assert.equal(
    isReleaseMetadataOnly(
      [file],
      workspace,
      () => {
        throw new Error('Missing baseline');
      },
      () => JSON.stringify(after),
    ),
    false,
  );
});

test('plugin changes check the plugin and its consumers', () => {
  const projects = [
    {
      directory: 'plugins/notes',
      name: '@texivora/notes-plugin',
      dependencies: [],
    },
    {
      directory: 'packages/backend',
      name: '@texivora/backend',
      dependencies: ['@texivora/notes-plugin'],
    },
    {
      directory: 'apps/studio',
      name: '@texivora/studio',
      dependencies: ['@texivora/backend'],
    },
  ];
  assert.deepEqual(resolveAffected(['plugins/notes/src/index.ts'], projects), {
    packages: [
      '@texivora/notes-plugin',
      '@texivora/backend',
      '@texivora/studio',
    ],
    e2e: ['studio', 'website'],
    deploy: ['studio'],
  });
});

test('real Git baselines preserve validation and independent failed-deploy retries', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-ci-'));

  function git(...args) {
    return execFileSync('git', args, {
      cwd: directory,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  }

  function write(file, value) {
    const target = join(directory, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, value);
  }

  function commit(message) {
    git('add', '.');
    git('commit', '-qm', message);
  }

  function plan() {
    const output = execFileSync(
      process.execPath,
      [fileURLToPath(new URL('./affected.mjs', import.meta.url))],
      {
        cwd: directory,
        encoding: 'utf8',
        env: { ...process.env, BASE_SHA: '' },
      },
    );

    return Object.fromEntries(
      output
        .trim()
        .split('\n')
        .map((line) => {
          const split = line.indexOf('=');

          return [line.slice(0, split), JSON.parse(line.slice(split + 1))];
        }),
    );
  }

  try {
    git('init', '-q');
    git('config', 'user.name', 'CI test');
    git('config', 'user.email', 'ci@example.test');
    const studio = {
      name: '@texivora/studio',
      version: '0.1.0',
      dependencies: { '@texivora/backend': 'workspace:*' },
    };
    write('apps/studio/package.json', JSON.stringify(studio));
    write(
      'apps/website/package.json',
      JSON.stringify({ name: '@texivora/website', version: '0.1.0' }),
    );
    write(
      'packages/backend/package.json',
      JSON.stringify({ name: '@texivora/backend', version: '0.1.0' }),
    );
    commit('Initial validated runtime');
    assert.deepEqual(plan().e2e, ['studio', 'website']);
    git('tag', 'validated/main');
    git('tag', 'deployed/studio');
    git('tag', 'deployed/website');
    write(
      'apps/studio/package.json',
      JSON.stringify({ ...studio, version: '0.2.0' }),
    );
    commit('Version only');
    assert.deepEqual(plan(), { packages: [], e2e: [], deploy: ['studio'] });
    write('apps/studio/src/runtime.ts', 'export const changed = true;');
    commit('Runtime change');
    assert.deepEqual(plan(), {
      packages: ['@texivora/studio'],
      e2e: ['studio', 'website'],
      deploy: ['studio'],
    });
    git('tag', '--force', 'validated/main');
    write(
      'README.md',
      'Documentation after validation but before a successful deploy.',
    );
    commit('Documentation');
    assert.deepEqual(plan(), { packages: [], e2e: [], deploy: ['studio'] });
    git('tag', '--delete', 'validated/main');
    assert.deepEqual(plan().e2e, ['studio', 'website']);
  } finally {
    if (
      dirname(resolve(directory)) !== resolve(tmpdir()) ||
      !basename(directory).startsWith('texivora-ci-')
    ) {
      throw new Error('Unexpected temporary repository path.');
    }

    rmSync(directory, { recursive: true, force: true });
  }
});

test('deploys are announced now unless the pending version PR redeploys them', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-ci-'));

  function git(...args) {
    return execFileSync('git', args, {
      cwd: directory,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  }

  function write(file, value) {
    const target = join(directory, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(value));
  }

  function pending(from, to) {
    const output = execFileSync(
      process.execPath,
      [
        fileURLToPath(new URL('./affected.mjs', import.meta.url)),
        'pending',
        from,
        to,
      ],
      { cwd: directory, encoding: 'utf8' },
    ).trim();
    assert.match(output, /^pending_deploys=/);

    return JSON.parse(output.slice('pending_deploys='.length));
  }

  const studio = { name: '@texivora/studio', version: '0.1.0' };
  const ui = { name: '@texivora/ui', version: '0.1.0' };

  try {
    git('init', '-q');
    git('config', 'user.name', 'CI test');
    git('config', 'user.email', 'ci@example.test');
    write('apps/studio/package.json', studio);
    write('apps/website/package.json', {
      name: '@texivora/website',
      version: '0.1.0',
      dependencies: { '@texivora/ui': 'workspace:*' },
    });
    write('packages/ui/package.json', ui);
    write('pnpm-lock.yaml', { lockfileVersion: 1 });
    git('add', '.');
    git('commit', '-qm', 'Feature with a lockfile change');
    const feature = git('rev-parse', 'HEAD');

    // A Studio-only changeset: the version merge redeploys Studio, not Website.
    git('switch', '-qc', 'changeset-release/main');
    write('apps/studio/package.json', { ...studio, version: '0.2.0' });
    git('commit', '-qam', 'Version Studio');
    assert.deepEqual(pending(feature, 'HEAD'), ['studio']);
    assert.deepEqual(announcedApps(['studio', 'website'], ['studio']), [
      'website',
    ]);

    // A shared package bump redeploys both apps, so both wait.
    write('packages/ui/package.json', { ...ui, version: '0.2.0' });
    git('commit', '-qam', 'Version UI');
    assert.deepEqual(pending(feature, 'HEAD'), ['studio', 'website']);
    assert.deepEqual(
      announcedApps(['studio', 'website'], ['studio', 'website']),
      [],
    );

    // An unreadable version PR defers nothing rather than dropping announcements.
    assert.deepEqual(pending(feature, 'missing-branch'), []);
  } finally {
    if (
      dirname(resolve(directory)) !== resolve(tmpdir()) ||
      !basename(directory).startsWith('texivora-ci-')
    ) {
      throw new Error('Unexpected temporary repository path.');
    }

    rmSync(directory, { recursive: true, force: true });
  }
});

test('browser tests run once a stacked PR targets main', () => {
  assert.equal(isStackedLayer('feat/site-publishing'), true);
  assert.equal(isStackedLayer('main'), false);
  // Pushes and manual runs have no base branch and keep their browser tests.
  assert.equal(isStackedLayer(''), false);
  assert.equal(isStackedLayer(undefined), false);
});

test('a merge reuses browser tests only for the exact tested PR head', () => {
  const merge = {
    parents: ['main', 'pr-head'],
    tree: 'tree-a',
    headTree: 'tree-a',
    needed: ['studio'],
    tested: ['studio', 'website'],
  };

  assert.equal(reusesTestedMerge(merge), true);
  // Main still needs an app this PR never ran.
  assert.equal(
    reusesTestedMerge({
      ...merge,
      needed: ['studio', 'website'],
      tested: ['studio'],
    }),
    false,
  );
  assert.equal(reusesTestedMerge({ ...merge, tested: [] }), false);
  // The merge combined the PR with main changes it never ran with.
  assert.equal(reusesTestedMerge({ ...merge, headTree: 'tree-b' }), false);
  // A direct push or squash merge has one parent.
  assert.equal(reusesTestedMerge({ ...merge, parents: ['pr-head'] }), false);
});

test('only successful browser checks count, for the apps they name', () => {
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests (studio)', conclusion: 'failure' },
      { name: 'Browser tests (studio)', conclusion: 'success' },
      { name: 'Browser tests (website)', conclusion: 'skipped' },
      { name: 'CI passed', conclusion: 'success' },
    ]),
    ['studio'],
  );
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests (studio, website)', conclusion: 'success' },
    ]),
    ['studio', 'website'],
  );
  // A check that does not name its apps proves nothing.
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests', conclusion: 'success' },
      { name: 'Browser tests ()', conclusion: 'success' },
    ]),
    [],
  );
});
