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
import { durations } from '../tests/e2e/durations.mjs';
import {
  announcedApps,
  isReleaseMetadataOnly,
  isStackedLayer,
  passedWhole,
  readWorkspace,
  resolveAffected,
  reusesTestedMerge,
  runsRelatedTests,
  selectSpecs,
  shardSpecs,
  specApps,
  testedApps,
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
  ['workflow', ['.github/workflows/ci.yml'], all, ['studio', 'website'], []],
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

test('a merge reuses the checks of its PR head only if they left nothing out', () => {
  const checks = [
    { name: 'CI passed', conclusion: 'success', suite: 1 },
    // A stacked PR's run succeeds without running anything.
    { name: 'Choose checks', conclusion: 'success', suite: 2 },
    { name: 'CI passed', conclusion: 'failure', suite: 3 },
  ];
  const isPassed = (event, suite, isBaseValidated = true) =>
    passedWhole({ checks, runs: [{ event, suite }], isBaseValidated });

  assert.equal(isPassed('workflow_dispatch', 1, false), true);
  assert.equal(isPassed('pull_request', 1), true);
  assert.equal(isPassed('pull_request', 1, false), false);
  assert.equal(isPassed('workflow_dispatch', 2), false);
  assert.equal(isPassed('workflow_dispatch', 3), false);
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
    write(
      'apps/studio/wrangler.jsonc',
      '{ "main": "a.ts", "env": { "production": {} } }',
    );
    write('tests/e2e/editor.spec.ts', '');
    write('tests/e2e/website.spec.ts', '');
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
    // A manifest is not imported by tests, so every test would run.
    assert.deepEqual(plan(), {
      packages: [],
      e2e: [],
      configs: [],
      stacked: false,
      deploy: ['studio'],
      specs: [],
      shards: [],
      since: '',
    });
    write('apps/studio/src/runtime.ts', 'export const changed = true;');
    commit('Runtime change');
    assert.deepEqual(plan(), {
      packages: ['@texivora/studio'],
      e2e: ['studio'],
      configs: [],
      stacked: false,
      deploy: ['studio'],
      specs: ['editor.spec.ts'],
      shards: [{ apps: ['studio'], part: '1 of 1', specs: ['editor.spec.ts'] }],
      // The version change since validation is a manifest, so every test runs.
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
      stacked: false,
      deploy: ['studio'],
      specs: [],
      shards: [],
      since: git('rev-parse', 'validated/main'),
      configs: [],
    });
    git('tag', '--force', 'deployed/studio');
    write(
      'apps/studio/wrangler.jsonc',
      '{ "main": "a.ts", "env": { "production": { "routes": [] } } }',
    );
    commit('Production config');
    // No test reads it, but it still has to be deployed.
    assert.deepEqual(plan(), {
      packages: [],
      e2e: [],
      configs: ['studio'],
      stacked: false,
      deploy: ['studio'],
      specs: [],
      shards: [],
      since: git('rev-parse', 'validated/main'),
    });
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

test('a merge reuses browser tests only for the files that were tested', () => {
  const merge = {
    parents: ['main', 'pr-head'],
    isSame: true,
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
  assert.equal(reusesTestedMerge({ ...merge, isSame: false }), false);
  // A direct push or squash merge has one parent.
  assert.equal(reusesTestedMerge({ ...merge, parents: ['pr-head'] }), false);
});

test('only successful browser checks count, for the apps they name', () => {
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests (studio) 1 of 1', conclusion: 'failure' },
      { name: 'Browser tests (studio) 1 of 1', conclusion: 'success' },
      { name: 'Browser tests (website) 1 of 1', conclusion: 'skipped' },
      { name: 'CI passed', conclusion: 'success' },
    ]),
    ['studio'],
  );
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests (studio) 1 of 2', conclusion: 'success' },
      { name: 'Browser tests (studio, website) 2 of 2', conclusion: 'success' },
    ]),
    ['studio', 'website'],
  );

  // One machine's part proves nothing until every other part passed too.
  for (const conclusion of ['failure', 'cancelled', null]) {
    assert.deepEqual(
      testedApps([
        { name: 'Browser tests (studio) 1 of 2', conclusion: 'success' },
        { name: 'Browser tests (studio, website) 2 of 2', conclusion },
      ]),
      [],
    );
  }

  // Two runs of one commit can choose different specs, so their parts do not
  // add up to a whole run.
  const first = {
    name: 'Browser tests (studio) 1 of 2',
    conclusion: 'success',
    suite: 1,
  };
  const second = { ...first, name: 'Browser tests (studio) 2 of 2' };
  assert.deepEqual(testedApps([first, { ...second, suite: 2 }]), []);
  assert.deepEqual(testedApps([first, second]), ['studio']);

  // Main runs whole suites, so a PR that ran some of the specs is not enough.
  assert.deepEqual(
    testedApps([
      {
        name: 'Browser tests (studio) 1 of 1, selected',
        conclusion: 'success',
      },
    ]),
    [],
  );

  // A check that does not name its apps proves nothing.
  assert.deepEqual(
    testedApps([
      { name: 'Browser tests', conclusion: 'success' },
      { name: 'Browser tests () 1 of 1', conclusion: 'success' },
      { name: 'Browser tests (studio)', conclusion: 'success' },
    ]),
    [],
  );
});

const suites = {
  studio: ['editor.spec.ts', 'lists.spec.ts', 'workspace-editor.spec.ts'],
  website: ['website.spec.ts'],
};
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
    { apps: ['studio'], part: '1 of 1, selected', specs: ['lists.spec.ts'] },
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
  const pick = (files, scope) =>
    selectSpecs(files, workspace, suites, { claims, scope });

  // A file one spec of its own app claims runs only that spec.
  assert.deepEqual(pick(['apps/studio/src/lists/panel.tsx']), [
    'lists.spec.ts',
  ]);
  // A claim from another app's spec adds it to the file's own app's suite.
  assert.deepEqual(pick(['apps/studio/src/login.tsx']), [
    ...suites.studio,
    'website.spec.ts',
  ]);
  // A file nothing claims runs the whole suite of each app it affects.
  assert.deepEqual(pick(['apps/studio/src/editor.tsx']), suites.studio);
  assert.deepEqual(pick(['packages/ui/src/button.tsx']), [
    ...suites.studio,
    'website.spec.ts',
  ]);
  // A spec runs alone when it changes, and not at all once it is deleted.
  assert.deepEqual(pick(['tests/e2e/editor.spec.ts']), ['editor.spec.ts']);
  assert.deepEqual(pick(['tests/e2e/removed.spec.ts']), []);
  // Shared browser test code runs everything.
  assert.deepEqual(pick(['tests/e2e/helpers.ts']), [
    ...suites.studio,
    'website.spec.ts',
  ]);
  // Unit tests and docs run no browser specs.
  assert.deepEqual(pick(['apps/studio/test/lists.test.ts', 'README.md']), []);
  assert.deepEqual(specApps(['lists.spec.ts'], suites), ['studio']);

  // On main a claim adds specs, and never replaces a suite.
  assert.deepEqual(
    pick(['apps/studio/src/lists/panel.tsx'], 'whole'),
    suites.studio,
  );
  assert.deepEqual(pick(['apps/studio/src/login.tsx'], 'whole'), [
    ...suites.studio,
    'website.spec.ts',
  ]);
  assert.deepEqual(pick(['README.md'], 'whole'), []);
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
      ['apps/studio/src/a.tsx', 'packages/database/src/b.ts', 'docs/c.md'],
      workspace,
    ),
    true,
  );

  for (const file of [
    'packages/database/d1-migrations/0036_change.sql',
    'apps/studio/package.json',
    'apps/studio/vitest.config.ts',
    'apps/studio/src/styles.css',
    'pnpm-lock.yaml',
    'scripts/ci.mjs',
  ]) {
    assert.equal(runsRelatedTests([file], workspace), false, file);
  }

  assert.equal(runsRelatedTests(undefined, workspace), false);
});
