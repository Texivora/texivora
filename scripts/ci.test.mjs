import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserCommand, checkCommands, runCommands } from './ci.mjs';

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
  assert.throws(() => checkCommands(['--all'], projects));
});

test('runs all selected browser projects once without cross-machine sharding', () => {
  assert.deepEqual(browserCommand(['studio', 'website', 'studio']), [
    'exec',
    'playwright',
    'test',
    '--project',
    'studio',
    '--project',
    'website',
  ]);
  assert.deepEqual(browserCommand(['website']), [
    'exec',
    'playwright',
    'test',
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
