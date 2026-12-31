import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  affectsTypes,
  browserCommand,
  checkCommands,
  commitCommands,
  configCommands,
  isDocumentation,
  policyCommands,
  pushCommands,
  runCommands,
  runTogether,
} from './ci.mjs';
import { readProjects } from './tag-releases.mjs';

const workflow = readFileSync(
  new URL('../.github/workflows/ci.yml', import.meta.url),
  'utf8',
).replaceAll('\r\n', '\n');

// Evaluate the actual workflow guards, including GitHub's implicit success()
// when a guard omits a status function and an ancestor job was skipped.
function jobRuns(job, { github, needs, cancelled = false, skipped = false }) {
  const block = workflow.split(`\n  ${job}:\n`)[1]?.split(/\n  [\w-]+:\n/)[0];
  const guard = block?.match(/^    if: (.+)$/m)?.[1];
  assert.ok(guard, `Missing guard for ${job}`);

  if (!/\b(cancelled|always|success|failure)\(/.test(guard) && skipped) {
    return false;
  }

  return runInNewContext(guard.replace(/^\$\{\{\s*|\s*\}\}$/g, ''), {
    github,
    needs,
    always: () => true,
    cancelled: () => cancelled,
  });
}

function readJob(job) {
  return workflow.split(`\n  ${job}:\n`)[1].split(/\n  [\w-]+:\n/)[0];
}

test('a PR on top of another one is checked, but not reported as passed', () => {
  // `branches` would leave out PRs for another branch than main.
  assert.match(workflow, /\n  pull_request:\n  workflow_dispatch:\n/);

  for (const job of ['affected', 'checks']) {
    assert.doesNotMatch(readJob(job), /^    if: /m, job);
  }

  const name = readJob('passed').match(/^    name: \$\{\{ (.+) \}\}$/m)?.[1];
  assert.ok(name);

  for (const [stacked, shown] of [
    ['true', 'CI passed for the stack'],
    ['false', 'CI passed'],
    // Without an answer, a failed choice of checks is reported as usual.
    ['', 'CI passed'],
  ]) {
    const needs = { affected: { outputs: { stacked } } };
    assert.equal(runInNewContext(name, { needs }), shown);
  }
});

test('release jobs proceed after passing CI with skipped browser tests', () => {
  for (const [job, event, ref] of [
    ['release', 'push', 'main'],
    ['release', 'workflow_dispatch', 'main'],
    ['merge-release', 'workflow_dispatch', 'changeset-release/main'],
  ]) {
    const context = {
      github: { event_name: event, ref: `refs/heads/${ref}` },
      needs: { passed: { result: 'success' } },
      skipped: true,
    };
    assert.equal(jobRuns(job, context), true, job);
    assert.equal(jobRuns(job, { ...context, cancelled: true }), false, job);

    for (const result of ['failure', 'cancelled', 'skipped']) {
      assert.equal(
        jobRuns(job, { ...context, needs: { passed: { result } } }),
        false,
        `${job}: ${result}`,
      );
    }

    for (const github of [
      { event_name: 'pull_request', ref: `refs/heads/${ref}` },
      { event_name: event, ref: 'refs/heads/feature' },
    ]) {
      assert.equal(jobRuns(job, { ...context, github }), false, job);
    }
  }
});

test('nothing is deployed unless CI and the release job passed', () => {
  const context = {
    github: { event_name: 'push', ref: 'refs/heads/main' },
    needs: {
      passed: { result: 'success' },
      release: { result: 'success', outputs: { deploy: '["studio"]' } },
    },
    skipped: true,
  };

  assert.match(
    workflow,
    /\n {2}deploy:\n(?: {4}.*\n)*? {4}needs: \[.*\brelease\b.*\]/,
  );
  assert.equal(jobRuns('deploy', context), true);

  for (const job of ['passed', 'release']) {
    for (const result of ['failure', 'cancelled', 'skipped']) {
      assert.equal(
        jobRuns('deploy', {
          ...context,
          needs: {
            ...context.needs,
            [job]: { ...context.needs[job], result },
          },
        }),
        false,
        `${job}: ${result}`,
      );
    }
  }
});

test('Discord announces successful deploys and reports failed release preparation', () => {
  const context = {
    needs: {
      passed: { result: 'success' },
      deploy: { result: 'success' },
      release: { result: 'success' },
    },
    skipped: true,
  };

  assert.equal(jobRuns('notify-deploy', context), true);
  assert.equal(
    jobRuns('notify-deploy', { ...context, cancelled: true }),
    false,
  );

  for (const result of ['failure', 'cancelled', 'skipped']) {
    assert.equal(
      jobRuns('notify-deploy', {
        ...context,
        needs: { ...context.needs, deploy: { result } },
      }),
      false,
      `deploy: ${result}`,
    );
  }

  assert.equal(jobRuns('notify-failure', context), false);

  // A failed release holds the deploy back, so only the failure is reported.
  for (const results of [
    { deploy: { result: 'failure' } },
    { release: { result: 'failure' }, deploy: { result: 'skipped' } },
  ]) {
    const failed = { ...context, needs: { ...context.needs, ...results } };

    assert.equal(jobRuns('notify-failure', failed), true);
    assert.equal(jobRuns('notify-deploy', failed), false);
  }

  // The passed job reports CI failures itself, before it fails the run.
  assert.equal(
    jobRuns('notify-failure', {
      ...context,
      needs: { ...context.needs, passed: { result: 'failure' } },
    }),
    false,
  );
  const passed = workflow.split('\n  passed:\n')[1].split(/\n  [\w-]+:\n/)[0];
  assert.match(
    passed,
    /if: contains\(needs\.\*\.result, 'failure'\)\n\s+env:\n\s+DISCORD_WEBHOOK_URL/,
  );
  assert.ok(passed.indexOf('curl ') < passed.indexOf('run: exit 1'));
});

const projects = [
  {
    name: '@texivora/backend',
    scripts: {
      typecheck: 'tsc',
      build: 'tsc',
      test: 'unit',
      'test:integration': 'integration',
    },
  },
  {
    name: '@texivora/studio',
    scripts: { typecheck: 'tsc', build: 'vp build', test: 'unit' },
  },
];

test('checks selected packages together and omits only identical duplicate builds', () => {
  const commands = checkCommands(
    projects.map((project) => project.name),
    projects,
  );
  assert.deepEqual(
    commands.map((command) => command.at(-1)),
    ['typecheck', 'test', 'test:integration', 'build'],
  );
  assert.deepEqual(commands[0], [
    '--filter',
    '@texivora/backend',
    '--filter',
    '@texivora/studio',
    '-r',
    '--no-sort',
    'run',
    '--if-present',
    'typecheck',
  ]);
  assert.deepEqual(commands[2], [
    '--filter',
    '@texivora/backend',
    '-r',
    'run',
    '--if-present',
    'test:integration',
  ]);
  assert.deepEqual(commands[3], [
    '--filter',
    '@texivora/studio',
    '-r',
    'run',
    '--if-present',
    'build',
  ]);
  assert.deepEqual(checkCommands([], projects), []);
  assert.deepEqual(
    checkCommands(['@texivora/backend'], projects, 'abc123', [
      'test:integration',
    ]),
    [
      [
        '--filter',
        '@texivora/backend',
        '-r',
        'run',
        '--if-present',
        'test:integration',
        '--changed',
        'abc123',
        '--passWithNoTests',
      ],
    ],
  );
  assert.throws(() => checkCommands(['--all'], projects));
});

test('runs all selected browser projects once', () => {
  assert.deepEqual(browserCommand(['studio', 'website', 'studio']), [
    'test:e2e',
    '--project',
    'studio',
    '--project',
    'website',
  ]);
  assert.deepEqual(browserCommand(['website']), [
    'test:e2e',
    '--project',
    'website',
  ]);
  assert.throws(() => browserCommand([]));
  assert.throws(() => browserCommand(['unknown']));
});

test('propagates failures and stops subsequent validation commands', () => {
  const visited = [];
  assert.equal(
    runCommands([['first'], ['failed'], ['never']], (args) => {
      visited.push(args[0]);

      return args[0] === 'failed' ? 7 : 0;
    }),
    7,
  );
  assert.deepEqual(visited, ['first', 'failed']);
  assert.equal(
    runCommands([['spawn failure']], () => null),
    1,
  );
  assert.equal(
    runCommands([], () => 0),
    0,
  );
});

test('of commands that run together, a failure stops what has not started', async () => {
  const visited = [];
  let fail;
  const failed = new Promise((resolve) => {
    fail = resolve;
  });
  const status = await runTogether(
    [
      [['first'], ['failed'], ['never']],
      [['slow'], ['also never']],
    ],
    async ([name]) => {
      visited.push(name);

      if (name === 'failed') {
        fail();

        return 7;
      }

      if (name === 'slow') {
        await failed;
        // By the next timer, the failure has been seen.
        await new Promise((resolve) => {
          setTimeout(resolve, 1);
        });
      }

      return 0;
    },
  );

  assert.equal(status, 7);
  assert.deepEqual(visited.sort(), ['failed', 'first', 'slow']);
  assert.equal(await runTogether([[], [['spawn']]], async () => null), 1);
  assert.equal(await runTogether([[], []], async () => 0), 0);
});

test('a commit checks types, and a push what a computer does quickly', () => {
  const names = projects.map(({ name }) => name);

  assert.deepEqual(
    commitCommands(projects, { packages: names }),
    checkCommands(names, projects, undefined, ['typecheck']),
  );
  assert.deepEqual(commitCommands(projects, { packages: [] }), []);
  assert.deepEqual(
    pushCommands(projects, { packages: names, since: 'abc123' }),
    [
      policyCommands,
      checkCommands(names, projects, 'abc123', ['typecheck', 'test']),
    ],
  );
  assert.deepEqual(pushCommands(projects, { packages: [] }), [
    policyCommands,
    [],
  ]);
  assert.ok(isDocumentation(['plans/README.md', '.changeset/a.md']));
  assert.ok(affectsTypes(['a/b.sql', 'apps/studio/src/router.tsx']));
  assert.ok(!affectsTypes(['scripts/ci.mjs', '.github/workflows/ci.yml']));
  assert.ok(!isDocumentation(['README.md', 'package.json']));
  assert.ok(!isDocumentation(['apps/studio/CHANGELOG.md']));
  assert.ok(!isDocumentation(['.changeset/config.json']));
  assert.deepEqual(browserCommand(['studio'], ['editor.spec.ts']).slice(0, 2), [
    'test:e2e',
    'tests/e2e/editor.spec.ts',
  ]);
  // CI runs everything, so no check can be left to a computer.
  assert.deepEqual(
    [...workflow.matchAll(/run: (pnpm (?!release:|exec ).*)/g)].map(
      ([, command]) => command,
    ),
    [
      'pnpm ci:policy',
      'pnpm changeset:check',
      'pnpm ci:check',
      'pnpm ci:config',
      'pnpm ci:integration',
      'pnpm ci:browser',
    ],
  );
});

test('integration tests run whenever a package that has them is affected', () => {
  const guarded = [
    ...workflow
      .split('\n  integration:\n')[1]
      .split(/\n  [\w-]+:\n/)[0]
      .matchAll(/'(@texivora\/[\w-]+)'/g),
  ].map(([, name]) => name);

  assert.deepEqual(
    readProjects()
      .filter((project) => project.scripts?.['test:integration'])
      .map(({ name }) => name),
    guarded,
  );
});
