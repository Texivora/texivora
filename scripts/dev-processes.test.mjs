import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDevProcesses, findStaleRoutes } from './dev-processes.mjs';

const root = 'C:\\code\\texivora';
const modules = `${root}\\node_modules`;

function entry(pid, ppid, name, command, started = pid) {
  return { pid, ppid, name, command, started };
}

function pids(processes, from = root) {
  return findDevProcesses(processes, from)
    .map(({ pid }) => pid)
    .sort((a, b) => a - b);
}

test('finds dev servers and everything they started', () => {
  assert.deepEqual(
    pids([
      entry(
        10,
        1000,
        'node.exe',
        `node   "${modules}\\.bin\\\\..\\portless\\dist\\cli.js" run vp dev`,
      ),
      entry(11, 10, 'cmd.exe', 'cmd.exe /d /s /c "vp dev --port 4460"'),
      entry(12, 11, 'workerd.exe', `${modules}\\workerd.exe serve`),
      entry(
        20,
        1000,
        'node.exe',
        `node "${root}\\apps\\sites\\node_modules\\.bin\\\\..\\wrangler\\bin\\wrangler.js" dev --port 3002`,
      ),
      entry(30, 1000, 'workerd.exe', `${modules}\\workerd.exe serve`),
    ]),
    [10, 11, 12, 20, 30],
  );
  assert.deepEqual(
    pids(
      [
        entry(
          10,
          5,
          'node',
          'node /code/texivora/apps/studio/node_modules/.bin/../vite-plus/bin/vp dev',
        ),
      ],
      '/code/texivora',
    ),
    [10],
  );
});

test('leaves other programs that mention the checkout alone', () => {
  assert.deepEqual(
    pids([
      entry(1, 0, 'claude.exe', `claude.exe --add-dir ${root}`),
      entry(
        2,
        1,
        'node.exe',
        `node ${root}\\apps\\studio\\node_modules\\wrangler\\bin\\wrangler.js dev --config C:\\temp\\wrangler.json --port 3100`,
      ),
      entry(3, 2, 'workerd.exe', `${modules}\\workerd.exe serve`),
      entry(
        4,
        1,
        'node.exe',
        `node ${modules}\\portless\\dist\\cli.js proxy start --port 443`,
      ),
      entry(
        5,
        1,
        'node.exe',
        `node ${root}\\worktrees\\other\\node_modules\\portless\\dist\\cli.js run vp dev`,
      ),
      entry(
        6,
        1,
        'node.exe',
        `node ${root}-two\\node_modules\\portless\\dist\\cli.js run vp dev`,
      ),
    ]),
    [],
  );
});

test('does not take an older process for a child after its ID is reused', () => {
  assert.deepEqual(
    pids([
      entry(
        10,
        1,
        'node.exe',
        `node ${modules}\\portless\\dist\\cli.js run vp dev`,
        200,
      ),
      entry(11, 10, 'postgres.exe', 'postgres.exe', 100),
    ]),
    [10],
  );
});

test('leaves the shared proxy that an app is starting alone', () => {
  assert.deepEqual(
    pids([
      entry(
        10,
        1,
        'node.exe',
        `node ${modules}\\portless\\dist\\cli.js run vp dev`,
      ),
      entry(
        11,
        10,
        'node.exe',
        `node ${modules}\\portless\\dist\\cli.js proxy start --port 443`,
      ),
      entry(12, 11, 'node.exe', 'node daemon.js'),
    ]),
    [10],
  );
});

test('releases an address whose owner started after it was taken', () => {
  const route = { hostname: 'texivora.localhost', pid: 2, registeredAt: 100 };
  const command = 'node portless/dist/cli.js run';

  assert.deepEqual(
    findStaleRoutes([route], [entry(2, 0, 'node.exe', command, 200)]),
    [route],
  );
  assert.deepEqual(
    findStaleRoutes([route], [entry(2, 0, 'node.exe', command, 50)]),
    [],
  );
});

test('releases only addresses whose owner is another program', () => {
  const processes = [
    entry(1, 0, 'pg_ctl.exe', ''),
    entry(2, 0, 'node.exe', `node ${modules}\\portless\\dist\\cli.js run`),
  ];
  const routes = [
    { hostname: 'studio.texivora.localhost', pid: 1 },
    { hostname: 'texivora.localhost', pid: 2 },
    { hostname: 'other.localhost', pid: 1 },
  ];

  assert.deepEqual(findStaleRoutes(routes, processes), [routes[0]]);
});
