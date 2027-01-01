import './clear-git-environment.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { basics, coverage } from '../tests/e2e/coverage.mjs';
import { durations } from '../tests/e2e/durations.mjs';
import {
  announcedApps,
  isReleaseMetadataOnly,
  readWorkspace,
  resolveAffected,
  runsRelatedTests,
  selectSpecs,
  shardSpecs,
  specApps,
} from './affected.mjs';
import { parseJsonc, productionConfigApps } from './worker-config.mjs';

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
  { directory: 'apps/latex', name: '@texivora/latex', dependencies: [] },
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
    ['studio'],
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
    ['studio'],
    [],
  ],
  [
    'sites worker, tested through Studio',
    ['apps/sites/src/serve.ts'],
    ['@texivora/sites'],
    ['studio'],
    ['sites'],
  ],
  [
    'LaTeX worker, which has no browser tests',
    ['apps/latex/image/Dockerfile'],
    ['@texivora/latex'],
    [],
    ['latex'],
  ],
  ['browser test', ['tests/e2e/website.spec.ts'], [], ['website'], []],
  // It starts the browser tests, so some have to run.
  ['workflow', ['.github/workflows/ci.yml'], [], ['studio', 'website'], []],
  ['script', ['scripts/ci.mjs'], [], [], []],
  ['unrelated workflow', ['.github/workflows/pullfrog.yml'], [], [], []],
  [
    'lockfile, which the LaTeX worker does not use',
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
    ['latex', 'studio', 'sites', 'website'],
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
  const notes = 'apps/studio/release-notes.json';

  for (const [text, isMetadata] of [
    ['[{"version":"0.2.0","changes":["New"]}]', true],
    ['[{"version":', false],
  ]) {
    assert.equal(
      isReleaseMetadataOnly(
        [notes],
        workspace,
        () => '[]',
        () => text,
      ),
      isMetadata,
    );
  }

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
    e2e: ['studio'],
    deploy: ['studio'],
  });
});

test('a plugin that comes with Texivora ships with Studio', () => {
  assert.deepEqual(
    resolveAffected(['plugins/theme-toggle/src/index.ts'], readWorkspace())
      .deploy,
    ['studio', 'sites'],
  );

  // Only Studio draws this one, which no manifest says.
  assert.ok(
    resolveAffected(
      ['plugins/studio-updates/src/index.ts'],
      readWorkspace(),
    ).e2e.includes('studio'),
  );
});

test('real Git baselines preserve validation and independent failed-deploy retries', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-ci-'));

  if (
    dirname(resolve(directory)) !== resolve(tmpdir()) ||
    !basename(directory).startsWith('texivora-ci-')
  ) {
    throw new Error('Unexpected temporary repository path.');
  }

  if (
    dirname(resolve(directory)) !== resolve(tmpdir()) ||
    !basename(directory).startsWith('texivora-ci-')
  ) {
    throw new Error('Unexpected temporary repository path.');
  }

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

  function plan({ base = '', releases = true } = {}) {
    const output = execFileSync(
      process.execPath,
      [fileURLToPath(new URL('./affected.mjs', import.meta.url))],
      {
        cwd: directory,
        encoding: 'utf8',
        env: { ...process.env, BASE_SHA: base, RELEASE_RUN: String(releases) },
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
    write(
      'apps/studio/wrangler.jsonc',
      '{ "main": "a.ts", "env": { "production": {} } }',
    );
    write('tests/e2e/editor.spec.ts', '');
    write('tests/e2e/website.spec.ts', '');
    write('apps/studio/test/runtime.test.ts', '');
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
    assert.deepEqual(plan(), {
      packages: [],
      e2e: [],
      configs: [],
      scripts: false,
      deploy: ['studio'],
      specs: [],
      shards: [],
      // Its files would run everything, but they passed already.
      since: '',
    });
    write('apps/studio/src/runtime.ts', 'export const changed = true;');
    commit('Runtime change');
    const specs = ['editor.spec.ts', 'website.spec.ts'];
    const branch = plan({ base: git('rev-parse', 'HEAD^'), releases: false });
    assert.deepEqual(branch.packages, ['@texivora/studio']);
    assert.deepEqual(branch.e2e, ['studio']);
    assert.equal(branch.scripts, false);
    // It is about to be deployed, so everything runs once.
    assert.deepEqual(plan(), {
      packages: ['@texivora/studio', '@texivora/website', '@texivora/backend'],
      e2e: ['studio', 'website'],
      configs: [],
      scripts: true,
      deploy: ['studio'],
      specs,
      shards: [{ apps: ['studio', 'website'], part: '1 of 1', specs }],
      since: '',
    });
    git('tag', '--force', 'validated/main');
    write(
      'README.md',
      'Documentation after validation but before a successful deploy.',
    );
    commit('Documentation');
    assert.deepEqual(plan(), {
      packages: [],
      e2e: [],
      deploy: ['studio'],
      specs: [],
      shards: [],
      since: git('rev-parse', 'validated/main'),
      configs: [],
      scripts: false,
    });
    write('apps/studio/test/runtime.test.ts', '// More.');
    commit('Test');
    // Nothing new is deployed, so only what changed is checked.
    assert.deepEqual(plan().packages, ['@texivora/studio']);
    assert.deepEqual(plan().specs, []);
    git('tag', '--force', 'validated/main');
    git('tag', '--force', 'deployed/studio');
    write(
      'apps/studio/wrangler.jsonc',
      '{ "main": "a.ts", "env": { "production": { "routes": [] } } }',
    );
    commit('Production config');
    const base = git('rev-parse', 'validated/main');
    assert.deepEqual(plan({ base, releases: false }), {
      packages: [],
      e2e: [],
      configs: ['studio'],
      scripts: true,
      deploy: ['studio'],
      specs: [],
      shards: [],
      since: base,
    });
    assert.deepEqual(plan(), {
      packages: ['@texivora/studio', '@texivora/website', '@texivora/backend'],
      e2e: ['studio', 'website'],
      configs: ['studio'],
      scripts: true,
      deploy: ['studio'],
      specs,
      shards: [{ apps: ['studio', 'website'], part: '1 of 1', specs }],
      since: '',
    });
    git('tag', '--delete', 'validated/main');
    assert.deepEqual(plan().e2e, ['studio', 'website']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('checks are chosen and deploys announced without installed packages', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-bare-'));

  try {
    for (const file of [
      'scripts/affected.mjs',
      'scripts/tag-releases.mjs',
      'scripts/worker-config.mjs',
      'tests/e2e/coverage.mjs',
      'tests/e2e/durations.mjs',
      'tests/e2e/website.spec.ts',
    ]) {
      cpSync(
        fileURLToPath(new URL(`../${file}`, import.meta.url)),
        join(directory, file),
      );
    }

    const options = { cwd: directory, stdio: ['ignore', 'pipe', 'pipe'] };
    execFileSync(process.execPath, ['scripts/affected.mjs'], options);
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        "import { announcedApps } from './scripts/affected.mjs'; announcedApps([], []);",
      ],
      options,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Worker configs are read as TypeScript reads them', () => {
  for (const app of ['studio', 'latex', 'sites', 'website']) {
    const text = readFileSync(
      new URL(`../apps/${app}/wrangler.jsonc`, import.meta.url),
      'utf8',
    );
    assert.deepEqual(
      parseJsonc(text),
      ts.parseConfigFileTextToJson('wrangler.jsonc', text).config,
    );
  }

  // Comment marks and commas inside strings are text.
  assert.deepEqual(
    parseJsonc(
      '{ /* a */ "url": "https://a.test/*", // b\n "list": ["\\",]", 1,], }',
    ),
    { url: 'https://a.test/*', list: ['",]', 1] },
  );
  assert.throws(() => parseJsonc('{ "main": }'));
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
    rmSync(directory, { recursive: true, force: true });
  }
});

const suites = {
  studio: ['editor.spec.ts', 'lists.spec.ts', 'workspace-editor.spec.ts'],
  website: ['website.spec.ts'],
};
const always = { studio: ['editor.spec.ts'], website: ['website.spec.ts'] };
const claims = {
  'lists.spec.ts': ['apps/studio/src/lists/**'],
  'website.spec.ts': ['apps/studio/src/login.tsx'],
};

test('browser specs are shared evenly between as few machines as needed', () => {
  const split = (seconds) =>
    shardSpecs([...suites.studio, 'website.spec.ts'], suites, seconds);

  assert.deepEqual(shardSpecs([], suites), []);
  // A few short specs are not worth a second machine's setup.
  assert.deepEqual(shardSpecs(['lists.spec.ts'], suites, {}), [
    { apps: ['studio'], part: '1 of 1', specs: ['lists.spec.ts'] },
  ]);
  assert.deepEqual(shardSpecs(['a', 'b'], suites, { a: 0, b: 0 }).length, 1);
  // Longest first, each to the machine with the least to do.
  assert.deepEqual(
    split({
      'editor.spec.ts': 100,
      'lists.spec.ts': 55,
      'website.spec.ts': 50,
      'workspace-editor.spec.ts': 5,
    }),
    [
      {
        apps: ['studio'],
        part: '1 of 2',
        specs: ['editor.spec.ts', 'workspace-editor.spec.ts'],
      },
      {
        apps: ['studio', 'website'],
        part: '2 of 2',
        specs: ['lists.spec.ts', 'website.spec.ts'],
      },
    ],
  );
});

test('every browser spec runs on exactly one machine', () => {
  const specs = readdirSync(new URL('../tests/e2e/', import.meta.url))
    .filter((file) => file.endsWith('.spec.ts'))
    .sort();
  const all = { studio: specs };

  assert.deepEqual(
    shardSpecs(specs, all)
      .flatMap((shard) => shard.specs)
      .sort(),
    specs,
  );
  // A renamed or deleted spec leaves its number behind.
  assert.deepEqual(
    Object.keys(durations).filter((spec) => !specs.includes(spec)),
    [],
  );
});

test('browser specs are chosen file by file', () => {
  const pick = (files) =>
    selectSpecs(files, workspace, suites, { claims, always });

  // A file one spec of its own app claims runs only that spec.
  assert.deepEqual(pick(['apps/studio/src/lists/panel.tsx']), [
    'lists.spec.ts',
  ]);
  // A claim from another app's spec adds it to the basics of the file's own app.
  assert.deepEqual(pick(['apps/studio/src/login.tsx']), [
    'editor.spec.ts',
    'website.spec.ts',
  ]);
  // A file nothing claims runs the basics of each app it affects.
  assert.deepEqual(pick(['apps/studio/src/other.tsx']), ['editor.spec.ts']);
  assert.deepEqual(
    pick(['packages/ui/src/button.tsx', 'tests/e2e/helpers.ts']),
    ['editor.spec.ts', 'website.spec.ts'],
  );
  // A spec runs alone when it changes, and not at all once it is deleted.
  assert.deepEqual(pick(['tests/e2e/lists.spec.ts']), ['lists.spec.ts']);
  assert.deepEqual(pick(['tests/e2e/removed.spec.ts']), []);
  // Unit tests, docs and what chooses the specs run none.
  assert.deepEqual(
    pick([
      'apps/studio/test/lists.test.ts',
      'README.md',
      'tests/e2e/coverage.mjs',
      'scripts/ci.mjs',
    ]),
    [],
  );
  assert.deepEqual(specApps(['lists.spec.ts'], suites), ['studio']);
});

test('every spec that coverage names exists', () => {
  const specs = readdirSync(new URL('../tests/e2e/', import.meta.url));

  assert.deepEqual(
    [...Object.keys(coverage), ...Object.values(basics).flat()].filter(
      (spec) => !specs.includes(spec),
    ),
    [],
  );
});

test('only a change under env.production of a Worker config skips the tests', () => {
  const file = 'apps/sites/wrangler.jsonc';
  const before = `{
    // The Worker.
    "main": "src/index.ts",
    "env": { "alpha": { "vars": {} }, "production": { "routes": [] } },
  }`;
  const apps = (after, files = [file]) =>
    productionConfigApps(
      files,
      () => before,
      () => after,
    );

  assert.deepEqual(
    apps(before.replace('"routes": []', '"routes": [{ "pattern": "*/*" }]')),
    ['sites'],
  );
  assert.deepEqual(apps(before.replace('index.ts', 'other.ts')), []);
  assert.deepEqual(
    apps(before.replace('"vars": {}', '"vars": { "A": 1 }')),
    [],
  );
  assert.deepEqual(apps(before.replace('"production"', '"live"')), []);
  assert.deepEqual(apps('{'), []);
  assert.deepEqual(apps(before, ['apps/sites/src/index.ts']), []);
  assert.deepEqual(
    productionConfigApps(
      undefined,
      () => before,
      () => before,
    ),
    [],
  );
});

test('unit and integration tests are chosen by imports only for modules', () => {
  assert.equal(
    runsRelatedTests(
      [
        'apps/studio/src/a.tsx',
        'packages/database/src/b.ts',
        'docs/c.md',
        'scripts/ci.mjs',
      ],
      workspace,
    ),
    true,
  );

  for (const file of [
    'packages/database/d1-migrations/0036_change.sql',
    'apps/studio/vitest.config.ts',
    'apps/studio/package.json',
    'apps/studio/tsconfig.json',
    'pnpm-lock.yaml',
  ]) {
    assert.equal(runsRelatedTests([file], workspace), false, file);
  }

  assert.equal(runsRelatedTests(undefined, workspace), false);
});
