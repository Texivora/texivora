import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planBrowserRuns, resolveAffected } from './affected.mjs';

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
    ['@texivora/studio', '@texivora/database'],
    ['studio'],
    ['studio'],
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
    ['studio'],
    [],
  ],
  ['browser test', ['tests/e2e/website.spec.ts'], [], ['website'], []],
  ['workflow', ['.github/workflows/ci.yml'], all, ['studio', 'website'], []],
  ['unrelated workflow', ['.github/workflows/pullfrog.yml'], [], [], []],
  [
    'lockfile',
    ['pnpm-lock.yaml'],
    all,
    ['studio', 'website'],
    ['studio', 'website'],
  ],
  [
    'unknown base',
    undefined,
    all,
    ['studio', 'website'],
    ['studio', 'website'],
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

test('browser tests are shared between machines', () => {
  assert.deepEqual(planBrowserRuns(['studio', 'website']), [
    { app: 'studio', shard: '1/3' },
    { app: 'studio', shard: '2/3' },
    { app: 'studio', shard: '3/3' },
    { app: 'website', shard: '1/1' },
  ]);
  assert.deepEqual(planBrowserRuns([]), []);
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
    e2e: ['studio'],
    deploy: ['studio'],
  });
});
