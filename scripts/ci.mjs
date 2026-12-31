import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  readGitFile,
  readSuites,
  readWorkspace,
  resolveAffected,
  runsRelatedTests,
  selectSpecs,
  specApps,
  withoutConfigs,
} from './affected.mjs';
import { browserOrigins, browserWorkers } from './browser-config.mjs';
import { findBrowserPort } from './browser-ports.mjs';
import { readProjects } from './tag-releases.mjs';
import { takeTurn } from './turn.mjs';
import { productionConfigApps } from './worker-config.mjs';

/** Checks of the repository itself, before any package's. */
export const policyCommands = [
  ['test:scripts'],
  ['format:check'],
  ['plugins:release', '--check'],
];

/**
 * Whether these files are only text about the project. The commit hook formats
 * them, and nothing else can fail because of them. A changelog is not, because
 * Studio's build reads it.
 */
export function isDocumentation(files) {
  return files.every((file) => /(?<!CHANGELOG)\.md$|^docs\//.test(file));
}

/** Whether a type check can give another result because of these files. */
export function affectsTypes(files) {
  return files.some((file) =>
    /\.([cm]?ts|tsx|json)$|^pnpm-(lock|workspace)\.yaml$/.test(file),
  );
}

/**
 * What the commit hook runs, after it formatted and linted the staged files.
 * It is quick, and the push hook runs the rest.
 */
export function commitCommands(projects, affected) {
  return checkCommands(affected.packages, projects, undefined, ['typecheck']);
}

/**
 * What the push hook runs: the commands CI runs for what the push adds, chosen
 * by the same rules. Those in `together` don't depend on each other. Two at a
 * time is what a computer with other work on it has the memory for.
 */
export function pushCommands(projects, affected) {
  return {
    together: [
      [
        ...policyCommands,
        ...checkCommands(
          affected.packages,
          projects,
          affected.since,
          packageScripts,
        ),
      ],
      checkCommands(
        affected.packages,
        projects,
        affected.since,
        integrationScripts,
      ),
    ],
    after: [
      ...(affected.e2e.length
        ? [browserCommand(affected.e2e, affected.specs)]
        : []),
      // Last, because it replaces the builds the browser tests use.
      ...configCommands(affected.configs),
    ],
  };
}

/**
 * The push hook's environment. A browser run always starts Studio and the website,
 * whose builds contain each other's test address. It reuses builds only when
 * this push's checks made both; an older one points at another run's port.
 */
export function pushEnvironment(affected, port) {
  const built = ['studio', 'website'].every((app) =>
    affected.packages.includes(`@texivora/${app}`),
  );

  const origins = browserOrigins(0, port);

  return {
    CI: 'true',
    BROWSER_REUSE_BUILD: built ? 'true' : 'false',
    BROWSER_PORT: String(port),
    VITE_STUDIO_URL: origins.studio,
    VITE_WEBSITE_URL: origins.website,
  };
}

/** Every path the commit adds, changes or removes, both sides of a rename. */
function readStagedFiles() {
  return execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--no-renames', '-z'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean);
}

function readGit(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/** The commits on this branch that no remote branch has yet, newest first. */
function readUnpushedCommits() {
  return readGit('rev-list', '--first-parent', 'HEAD', '--not', '--remotes')
    .split('\n')
    .filter(Boolean);
}

/**
 * Every path changed by the unpushed commits. For a new branch of a stack
 * these are its own commits, and later only what a push adds.
 */
function readUnpushedFiles() {
  const oldest = readUnpushedCommits().at(-1);

  if (!oldest) {
    return [];
  }

  const log = readGit(
    'log',
    '-m',
    '--first-parent',
    '--no-renames',
    '--name-only',
    '--format=',
    'HEAD',
    '--not',
    '--remotes',
  );

  return [...new Set(log.split('\n').filter(Boolean))];
}

/** Stands for every check but the browser tests, beside the specs' names. */
const checksName = 'checks';

/** What no earlier run passed on exactly the same files. */
export function remaining(record, tree, names) {
  return record?.tree === tree
    ? names.filter((name) => !record.passed?.includes(name))
    : names;
}

/** What passed on these files, with what earlier runs passed on them. */
export function addPassed(record, tree, names) {
  return {
    tree,
    passed: [
      ...new Set([
        ...(record?.tree === tree ? (record.passed ?? []) : []),
        ...names,
      ]),
    ],
  };
}

function passedFile() {
  return readGit('rev-parse', '--git-path', 'checks-passed.json');
}

function readPassed() {
  const file = passedFile();

  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

function readTree() {
  return readGit('rev-parse', 'HEAD^{tree}');
}

/** Whether the files on disk are those of the last commit, and no others. */
function isClean() {
  return !readGit('status', '--porcelain');
}

/**
 * Remembers what passed, so that a push GitHub refused does not repeat it. If
 * the files changed while the checks ran, nobody knows which ones they saw.
 */
function rememberPassed(tree, names) {
  if (readTree() === tree && isClean()) {
    writeFileSync(
      passedFile(),
      JSON.stringify(addPassed(readPassed(), tree, names)),
    );
  }
}

/** What the unpushed commits affect. */
function readPushAffected() {
  const oldest = readUnpushedCommits().at(-1);
  const changed = readUnpushedFiles();

  if (!oldest || isDocumentation(changed)) {
    return undefined;
  }

  const configs = productionConfigApps(
    changed,
    (file) => readGitFile(`${oldest}^`, file),
    (file) => readGitFile('HEAD', file),
  );
  // No other check reads what only production uses.
  const files = withoutConfigs(changed, configs);
  const workspace = readWorkspace();
  const suites = readSuites();
  const specs = selectSpecs(files, workspace, suites);

  return {
    ...resolveAffected(files, workspace),
    configs,
    e2e: specApps(specs, suites),
    specs,
    since: runsRelatedTests(files, workspace) ? `${oldest}^` : undefined,
  };
}

/**
 * Checks what a push adds. A stacked PR is not checked in CI, so this is where
 * all of its checks run.
 */
async function runPushChecks(pnpm) {
  const found = readPushAffected();

  if (!found) {
    return 0;
  }

  await takeTurn('the checks of a push');

  const tree = readTree();
  const names = remaining(readPassed(), tree, [checksName, ...found.specs]);

  if (!names.length) {
    return 0;
  }

  if (!isClean()) {
    throw new Error(
      'Commit, stash or ignore your changes and new files first: the checks run on the files on disk.',
    );
  }

  const specs = found.specs.filter((spec) => names.includes(spec));
  const isChecked = !names.includes(checksName);
  const affected = {
    ...found,
    ...(isChecked && { packages: [], configs: [] }),
    specs,
    e2e: specApps(specs, readSuites()),
  };
  const env = {
    ...process.env,
    ...pushEnvironment(affected, await findBrowserPort(browserWorkers())),
  };

  if (affected.e2e.length) {
    // Before the minutes of other checks, rather than after them.
    const status = run(
      pnpm,
      ['exec', 'node', 'scripts/check-browser.mjs'],
      env,
    );

    if (status !== 0) {
      return status;
    }
  }

  const { together, after } = pushCommands(readProjects(), affected);

  if (!isChecked) {
    const status = await runTogether(together, (command, isShown) =>
      start(pnpm, command, env, isShown),
    );

    if (status !== 0) {
      return status;
    }
  }

  const status = runCommands(after, (command) => run(pnpm, command, env));

  if (status === 0) {
    rememberPassed(tree, names);
  } else if (!isChecked && !affected.configs.length) {
    // Only a browser test failed.
    rememberPassed(tree, [checksName]);
  }

  return status;
}

const integrationScripts = ['test:integration'];
const packageScripts = ['typecheck', 'test', 'build'];

/**
 * Package checks. With `changed`, unit and integration tests run only when
 * they import a file that changed since that commit.
 * CI runs `scripts` in two parts, on a machine each.
 */
export function checkCommands(
  names,
  projects,
  changed,
  scripts = ['typecheck', 'test', 'test:integration', 'build'],
) {
  if (
    !Array.isArray(names) ||
    names.some((name) => !projects.some((project) => project.name === name))
  ) {
    throw new Error('PACKAGES must contain known workspace package names.');
  }

  const commands = [];

  for (const script of scripts) {
    const selected = projects.filter(
      (project) =>
        names.includes(project.name) &&
        project.scripts?.[script] &&
        (script !== 'build' ||
          project.scripts.build !== project.scripts.typecheck),
    );

    if (selected.length) {
      commands.push([
        ...selected.flatMap((project) => ['--filter', project.name]),
        '-r',
        // Types don't need another package's result, so none waits for one.
        ...(script === 'typecheck' ? ['--no-sort'] : []),
        'run',
        '--if-present',
        script,
        ...(changed && script.startsWith('test')
          ? ['--changed', changed, '--passWithNoTests']
          : []),
      ]);
    }
  }

  return commands;
}

export function browserCommand(apps, specs = []) {
  if (
    !Array.isArray(apps) ||
    !apps.length ||
    apps.some((app) => !['studio', 'website'].includes(app))
  ) {
    throw new Error('APPS must contain studio and/or website.');
  }

  // Paths, not names: a name also matches longer ones, such as editor.spec.ts
  // matching workspace-editor.spec.ts. Playwright reads them before options.
  return [
    'test:e2e',
    ...specs.map((spec) => `tests/e2e/${spec}`),
    ...[...new Set(apps)].flatMap((app) => ['--project', app]),
  ];
}

/** Builds and packs each app as its production deploy does, without deploying. */
export function configCommands(apps) {
  if (
    !Array.isArray(apps) ||
    apps.some((app) => !['studio', 'sites', 'website'].includes(app))
  ) {
    throw new Error('CONFIGS must contain only studio, sites and website.');
  }

  return apps.map((app) => [
    'exec',
    'node',
    'scripts/deploy.mjs',
    app,
    '--dry-run',
  ]);
}

export function runCommands(commands, run) {
  for (const command of commands) {
    const status = run(command);

    if (status !== 0) {
      return status ?? 1;
    }
  }

  return 0;
}

/**
 * Runs lists of commands at the same time, each in order. After a failure no
 * list starts another command, and what already runs ends first. The first list shows what it does as it goes.
 */
export async function runTogether(lists, start) {
  let failed = 0;

  await Promise.all(
    lists.map(async (commands, index) => {
      for (const command of commands) {
        if (failed) {
          return;
        }

        const status = await start(command, index === 0);

        if (status !== 0) {
          failed ||= status ?? 1;
        }
      }
    }),
  );

  return failed;
}

function run(pnpm, command, env) {
  return spawnSync(process.execPath, [pnpm, ...command], {
    stdio: 'inherit',
    env,
  }).status;
}

/** One that is not shown prints everything once it ends, to keep it together. */
function start(pnpm, command, env, isShown) {
  return new Promise((resolve) => {
    const output = [];
    const child = spawn(process.execPath, [pnpm, ...command], {
      stdio: isShown ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      env,
    });
    child.stdout?.on('data', (data) => output.push(data));
    child.stderr?.on('data', (data) => output.push(data));
    child.on('error', () => resolve(1));
    child.on('close', (status) => {
      process.stdout.write(Buffer.concat(output));
      resolve(status);
    });
  });
}

function readCommitAffected() {
  const staged = readStagedFiles();

  if (!affectsTypes(staged)) {
    return { packages: [] };
  }

  return resolveAffected(
    withoutConfigs(
      staged,
      productionConfigApps(
        staged,
        (file) => readGitFile('HEAD', file),
        (file) => readGitFile('', file),
      ),
    ),
    readWorkspace(),
  );
}

async function main() {
  const pnpm = process.env.npm_execpath;

  if (!pnpm) {
    throw new Error('Run this through pnpm, such as pnpm check:commit.');
  }

  const mode = process.argv[2];
  const packageCommands = (scripts) =>
    checkCommands(
      JSON.parse(process.env.PACKAGES ?? '[]'),
      readProjects(),
      process.env.CHANGED_SINCE || undefined,
      scripts,
    );
  const modes = {
    policy: () => policyCommands,
    check: () => packageCommands(packageScripts),
    integration: () => packageCommands(integrationScripts),
    browser: () => [
      browserCommand(
        JSON.parse(process.env.APPS ?? '[]'),
        JSON.parse(process.env.SPECS ?? '[]'),
      ),
    ],
    config: () => configCommands(JSON.parse(process.env.CONFIGS ?? '[]')),
    commit: () => commitCommands(readProjects(), readCommitAffected()),
  };

  if (mode === 'push') {
    process.exitCode = await runPushChecks(pnpm);

    return;
  }

  if (!Object.hasOwn(modes, mode)) {
    throw new Error(`Usage: ci.mjs <${Object.keys(modes).join('|')}|push>`);
  }

  const commands = modes[mode]();

  if (mode === 'commit' && commands.length) {
    await takeTurn('the checks of a commit');
  }

  process.exitCode = runCommands(commands, (command) =>
    run(pnpm, command, process.env),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
