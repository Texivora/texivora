import './clear-git-environment.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkCoverage } from './check-changesets.mjs';
import { formatChangelogs } from './format-changelogs.mjs';
import {
  createReleases,
  planReleaseTags,
  readNotesSince,
  readProjects,
  readReleaseNotes,
  remainingReleases,
  retryPush,
} from './tag-releases.mjs';
import { orderChangesets, versionPackages } from './version-packages.mjs';

test('discovers plugin packages for release coverage and tags', () => {
  assert.ok(
    readProjects().some(
      (project) =>
        project.directory === 'plugins/notes' &&
        project.name === '@texivora/notes-plugin',
    ),
  );
});

const projects = [
  {
    name: '@texivora/studio',
    directory: 'apps/studio',
    version: '0.1.0',
    changelog: '## 0.1.0\n',
    private: true,
  },
  {
    name: '@texivora/website',
    directory: 'apps/website',
    version: '0.2.0',
    changelog: '## 0.2.0\n\n## 0.1.1\n\n## 0.1.0\n',
    private: true,
  },
  {
    name: '@texivora/ui',
    directory: 'packages/ui',
    version: '0.1.0',
    changelog: '## 0.1.0\n',
    private: true,
  },
];

test('requires a changeset introduced by this PR, not an inherited one', () => {
  assert.equal(
    checkCoverage(['apps/studio/src/a.ts'], projects, [
      {
        id: 'existing',
        releases: [{ name: '@texivora/studio', type: 'minor' }],
      },
    ]).length,
    1,
  );
});

test('checks each changed project and allows an explicit no-release changeset', () => {
  const files = [
    'apps/studio/src/a.ts',
    'packages/ui/src/b.ts',
    '.changeset/change.md',
  ];
  assert.deepEqual(
    checkCoverage(files, projects, [
      { id: 'change', releases: [{ name: '@texivora/studio', type: 'minor' }] },
    ]),
    ['Add a release changeset for @texivora/ui.'],
  );
  assert.deepEqual(
    checkCoverage(files, projects, [{ id: 'change', releases: [] }]),
    [],
  );
  assert.deepEqual(
    checkCoverage(
      ['.github/workflows/ci.yml', '.changeset/change.md'],
      projects,
      [{ id: 'change', releases: [] }],
    ),
    [],
  );
});

test('releases of the last hour count towards what GitHub allows', () => {
  const now = Date.parse('2026-12-30T12:00:00Z');

  assert.equal(
    remainingReleases(
      [
        ...Array(470).fill('2026-12-30T11:30:00Z'),
        ...Array(50).fill('2026-12-30T10:30:00Z'),
      ],
      now,
    ),
    10,
  );
  assert.equal(
    remainingReleases(Array(500).fill('2026-12-30T11:30:00Z'), now),
    0,
  );
});

test('plans independent, immutable tags and refuses public publishing', () => {
  assert.deepEqual(
    planReleaseTags(projects, [
      '@texivora/studio@0.1.0',
      '@texivora/website@0.1.0',
    ]).map(({ tag }) => tag),
    // Every version since the last tag, oldest first.
    [
      '@texivora/website@0.1.1',
      '@texivora/website@0.2.0',
      '@texivora/ui@0.1.0',
    ],
  );
  assert.deepEqual(
    planReleaseTags([{ ...projects[0], version: '0.0.0' }], []),
    [],
  );
  assert.throws(
    () => planReleaseTags([{ ...projects[0], private: false }], []),
    /private projects only/,
  );
});

test('a push that GitHub refuses is tried again, and fails in the end', async () => {
  let attempts = 0;
  const waits = [];

  function pushAfter(failures) {
    attempts = 0;

    return () => {
      attempts += 1;

      if (attempts <= failures) {
        throw new Error('remote rejected');
      }
    };
  }

  await retryPush(pushAfter(2), (time) => waits.push(time));
  assert.equal(attempts, 3);
  assert.equal(waits.length, 2);

  await assert.rejects(
    retryPush(pushAfter(Infinity), () => {}),
    /remote rejected/,
  );
  assert.equal(attempts, 5);
});

test('releases keep the order of each project, and one that fails stops only its own', async () => {
  const release = (name, version) => ({ project: { name }, version });
  const created = [];
  let waits = 0;

  await assert.rejects(
    createReleases(
      [
        release('a', '1.0.0'),
        release('a', '1.0.1'),
        release('a', '1.0.2'),
        release('b', '2.0.0'),
        release('b', '2.0.1'),
      ],
      async ({ project, version }) => {
        if (version === '1.0.1') {
          throw new Error('refused');
        }

        created.push(`${project.name}@${version}`);
      },
      async () => {
        waits += 1;
      },
    ),
    AggregateError,
  );
  assert.deepEqual(created.toSorted(), ['a@1.0.0', 'b@2.0.0', 'b@2.0.1']);
  assert.ok(created.indexOf('b@2.0.0') < created.indexOf('b@2.0.1'));
  assert.equal(waits, 4);
});

test('release notes hold one version only', () => {
  const changelog =
    '# Studio\n\n## 0.10.0\n\n- Newer\n\n## 0.1.0\n\n### Minor\n\n- First\n';

  assert.equal(readReleaseNotes(changelog, '0.10.0'), '- Newer');
  assert.equal(readReleaseNotes(changelog, '0.1.0'), '### Minor\n\n- First');
  assert.equal(readReleaseNotes(changelog, '9.0.0'), '');
});

test('deploy notes list every version added since the previous one', () => {
  const project = {
    name: 'studio',
    version: '0.3.0',
    changelog: '## 0.3.0\n\n- C\n\n## 0.2.0\n\n- B\n\n## 0.1.0\n\n- A\n',
  };

  assert.equal(
    readNotesSince(project, '0.1.0'),
    '2 new versions: 0.3.0, 0.2.0\n\n**studio@0.3.0**\n- C\n\n**studio@0.2.0**\n- B',
  );
  assert.equal(readNotesSince(project, '0.3.0'), '**studio@0.3.0**\n- C');
});

test('changesets are applied in commit order, uncommitted ones last', () => {
  assert.deepEqual(
    orderChangesets(
      ['a.md', 'b.md', 'new.md', 'c.md'],
      ['c.md', 'a.md', 'b.md'],
    ),
    ['c.md', 'a.md', 'b.md', 'new.md'],
  );
});

test('Changesets versions private apps independently, generates changelogs and consumes entries', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-release-test-'));
  const config = JSON.parse(
    readFileSync(new URL('../.changeset/config.json', import.meta.url), 'utf8'),
  );

  function write(path, value) {
    writeFileSync(
      join(directory, path),
      typeof value === 'string' ? value : JSON.stringify(value),
    );
  }

  try {
    mkdirSync(join(directory, '.changeset'));
    mkdirSync(join(directory, 'apps/studio'), { recursive: true });
    mkdirSync(join(directory, 'apps/website'), { recursive: true });
    mkdirSync(join(directory, 'packages/ui'), { recursive: true });
    write('package.json', {
      name: 'fixture-root',
      private: true,
      packageManager: 'pnpm@10.12.1',
      version: '0.0.0',
    });
    write('pnpm-workspace.yaml', 'packages:\n  - apps/*\n  - packages/*\n');
    write('.changeset/config.json', config);
    write(
      'biome.json',
      readFileSync(new URL('../biome.json', import.meta.url), 'utf8'),
    );
    write('apps/studio/package.json', {
      name: '@texivora/studio',
      private: true,
      version: '0.1.0',
      dependencies: { '@texivora/ui': 'workspace:*' },
    });
    write('apps/website/package.json', {
      name: '@texivora/website',
      private: true,
      version: '0.2.0',
    });
    write('packages/ui/package.json', {
      name: '@texivora/ui',
      private: true,
      version: '0.1.0',
    });
    write(
      '.changeset/studio-feature.md',
      '---\n"@texivora/studio": minor\n---\n\nAdd feedback capture.\n\nKeep the original page visible.\n',
    );
    write(
      '.changeset/ui-fix.md',
      '---\n"@texivora/ui": patch\n---\n\nFix keyboard hints.\n',
    );
    write('.changeset/tooling.md', '---\n{}\n\n---\n\n\n');
    write(
      '.changeset/another-feature.md',
      '---\n"@texivora/studio": minor\n---\n\nAdd a second feature.\n',
    );
    execFileSync('git', ['init', '--initial-branch=main'], {
      cwd: directory,
      stdio: 'pipe',
    });
    execFileSync('git', ['add', '.'], { cwd: directory });
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Release Test',
        '-c',
        'user.email=release@example.test',
        '-c',
        'core.hooksPath=NUL',
        'commit',
        '-m',
        'chore(test): initialize fixture',
      ],
      { cwd: directory, stdio: 'pipe' },
    );
    versionPackages(directory);

    const changelog = join(directory, 'apps/studio/CHANGELOG.md');
    const biome = fileURLToPath(
      import.meta.resolve('@biomejs/biome/bin/biome'),
    );
    const checkFormat = () =>
      execFileSync(process.execPath, [biome, 'format', changelog], {
        cwd: directory,
        stdio: 'pipe',
      });
    formatChangelogs(pathToFileURL(`${directory}/`));
    checkFormat();
    const formatted = readFileSync(changelog, 'utf8');
    formatChangelogs(pathToFileURL(`${directory}/`));
    assert.equal(readFileSync(changelog, 'utf8'), formatted);
    assert.match(formatted, /Keep the original page visible\./);
    assert.equal(existsSync(join(directory, '.changeset/tooling.md')), false);

    function manifest(path) {
      return JSON.parse(readFileSync(join(directory, path), 'utf8'));
    }

    // Two minor changes make two minor versions, each with its own notes.
    assert.match(manifest('apps/studio/package.json').version, /^0\.3\./);
    assert.match(readReleaseNotes(formatted, '0.2.0'), /Add a second feature/);
    assert.match(readReleaseNotes(formatted, '0.3.0'), /Add feedback capture/);
    assert.equal(manifest('apps/website/package.json').version, '0.2.0');
    assert.equal(manifest('packages/ui/package.json').version, '0.1.1');
    assert.equal(manifest('package.json').version, '0.0.0');
    assert.throws(
      () => readFileSync(join(directory, 'apps/website/CHANGELOG.md')),
      { code: 'ENOENT' },
    );
    assert.match(
      readFileSync(join(directory, 'apps/studio/CHANGELOG.md'), 'utf8'),
      /Add feedback capture/,
    );
    assert.match(
      readFileSync(join(directory, 'packages/ui/CHANGELOG.md'), 'utf8'),
      /Fix keyboard hints/,
    );
    assert.throws(
      () => readFileSync(join(directory, '.changeset/studio-feature.md')),
      { code: 'ENOENT' },
    );
    write('.changeset/no-release.md', '---\n---\n');
    execFileSync(
      process.execPath,
      [
        fileURLToPath(import.meta.resolve('@changesets/cli/bin.js')),
        'status',
        '--output',
        join(directory, 'status.json'),
      ],
      { cwd: directory, stdio: 'pipe' },
    );
    // Match Actions: the base exists only as a remote ref and HEAD is detached.
    execFileSync('git', ['update-ref', 'refs/remotes/origin/main', 'HEAD'], {
      cwd: directory,
    });
    execFileSync('git', ['add', '.'], { cwd: directory });
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Release Test',
        '-c',
        'user.email=release@example.test',
        '-c',
        'core.hooksPath=NUL',
        'commit',
        '-m',
        'chore(test): prepare release',
      ],
      { cwd: directory, stdio: 'pipe' },
    );
    execFileSync('git', ['checkout', '--detach'], {
      cwd: directory,
      stdio: 'pipe',
    });
    execFileSync('git', ['branch', '-D', 'main'], {
      cwd: directory,
      stdio: 'pipe',
    });
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL('./check-changesets.mjs', import.meta.url))],
      {
        cwd: directory,
        env: { ...process.env, BASE_BRANCH: 'main' },
        stdio: 'pipe',
      },
    );

    const plan = manifest('status.json');
    assert.deepEqual(
      checkCoverage(
        ['.github/workflows/ci.yml', '.changeset/no-release.md'],
        projects,
        plan.changesets,
      ),
      [],
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
