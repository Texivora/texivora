import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  addPassed,
  browserCommand,
  checkCommands,
  commitCommands,
  commitEnvironment,
  configCommands,
  policyCommands,
  remainingSpecs,
  runCommands,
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

test('a stacked PR starts no machine and is not reported as passed', () => {
  for (const [event, base, runs] of [
    ['pull_request', 'feat/below', false],
    ['pull_request', 'main', true],
    ['push', undefined, true],
    ['workflow_dispatch', undefined, true],
  ]) {
    const github = {
      event_name: event,
      event: base ? { pull_request: { base: { ref: base } } } : {},
    };
    assert.equal(jobRuns('affected', { github }), runs, `${event}: ${base}`);
  }

  const needs = { affected: { result: 'skipped', outputs: { stacked: '' } } };
  assert.equal(jobRuns('passed', { needs }), false);
});

test('a PR moved onto another one is neither checked nor reported as passed', () => {
  for (const job of ['checks', 'passed']) {
    for (const [stacked, runs] of [
      ['true', false],
      ['false', true],
      // Without an answer, a failed choice of checks is reported.
      ['', true],
    ]) {
      const needs = { affected: { outputs: { stacked } } };
      assert.equal(jobRuns(job, { needs }), runs, `${job}: ${stacked}`);
    }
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
      affected: { outputs: { deploy: '["studio"]' } },
      passed: { result: 'success' },
      release: { result: 'success' },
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
          needs: { ...context.needs, [job]: { result } },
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

test('the commit hook runs the commands CI does for what it affects', () => {
  const names = projects.map(({ name }) => name);

  assert.deepEqual(
    commitCommands(projects, {
      packages: names,
      e2e: ['studio', 'website'],
      configs: [],
    }),
    [
      ...policyCommands,
      ...checkCommands(names, projects),
      browserCommand(['studio', 'website']),
    ],
  );
  // A browser run reuses only builds this commit's checks made.
  assert.equal(
    commitEnvironment(
      {
        packages: ['@texivora/studio', '@texivora/website'],
        e2e: ['studio'],
      },
      20000,
    ).BROWSER_REUSE_BUILD,
    'true',
  );
  assert.equal(
    commitEnvironment({ packages: [], e2e: ['website'] }, 20000)
      .BROWSER_REUSE_BUILD,
    'false',
  );
  // The other app's build on disk would point at an earlier run's servers.
  assert.equal(
    commitEnvironment(
      { packages: ['@texivora/website'], e2e: ['website'] },
      20000,
    ).BROWSER_REUSE_BUILD,
    'false',
  );
  // The builds point at the servers the browser tests start.
  const environment = commitEnvironment({ packages: names, e2e: [] }, 20000);
  assert.equal(environment.BROWSER_PORT, '20000');
  assert.equal(environment.VITE_STUDIO_URL, 'http://localhost:20000');
  assert.equal(environment.VITE_WEBSITE_URL, 'http://localhost:20001');
  // Only modules changed: tests run when they import one, and the browser
  // runs the chosen specs by path.
  const related = commitCommands(projects, {
    packages: names,
    e2e: ['studio'],
    specs: ['editor.spec.ts'],
    configs: [],
    related: true,
  });
  assert.deepEqual(related, [
    ...policyCommands,
    ...checkCommands(names, projects, 'staged'),
    browserCommand(['studio'], ['editor.spec.ts']),
  ]);
  assert.ok(
    related.some(
      (command) =>
        command.includes('test') &&
        command.at(-2) === '--changed' &&
        command.at(-1) === '--passWithNoTests',
    ),
  );
  assert.deepEqual(browserCommand(['studio'], ['editor.spec.ts']).slice(0, 2), [
    'test:e2e',
    'tests/e2e/editor.spec.ts',
  ]);
  assert.ok(
    checkCommands(names, projects, 'abc123').some((command) =>
      command.join(' ').includes('--changed abc123'),
    ),
  );
  // Docs alone run only the repository's own checks.
  assert.deepEqual(
    commitCommands(projects, { packages: [], e2e: [], configs: [] }),
    policyCommands,
  );
  // A production config is tried out instead of tested.
  assert.deepEqual(
    commitCommands(projects, { packages: [], e2e: [], configs: ['sites'] }),
    [...policyCommands, ...configCommands(['sites'])],
  );
  // A check added to the workflow itself would be missing from the hook.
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

test('a push runs only the browser tests that the same files have not passed', () => {
  const committed = addPassed(undefined, 'a', ['editor.spec.ts']);
  const specs = ['editor.spec.ts', 'theme.spec.ts'];

  assert.deepEqual(remainingSpecs(undefined, 'a', specs), specs);
  assert.deepEqual(remainingSpecs(committed, 'a', specs), ['theme.spec.ts']);
  assert.deepEqual(remainingSpecs(committed, 'b', specs), specs);

  const pushed = addPassed(committed, 'a', ['theme.spec.ts']);

  assert.deepEqual(remainingSpecs(pushed, 'a', specs), []);
  // Other files start over.
  assert.deepEqual(addPassed(pushed, 'b', ['lists.spec.ts']), {
    tree: 'b',
    specs: ['lists.spec.ts'],
  });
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
