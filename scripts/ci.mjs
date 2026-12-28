import { execFileSync, spawnSync } from 'node:child_process';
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
import { productionConfigApps } from './worker-config.mjs';

/** Checks of the repository itself, before any package's. */
export const policyCommands = [['test:scripts'], ['format:check']];

/**
 * What the commit hook runs: the commands CI runs for what the commit
 * affects, chosen by the same rules. Of the browser tests it runs only those
 * that changed or claim a changed file; the push hook runs the rest.
 */
export function commitCommands(projects, affected) {
  return [
    ...policyCommands,
    ...checkCommands(
      affected.packages,
      projects,
      affected.related ? 'staged' : undefined,
    ),
    ...(affected.e2e.length
      ? [browserCommand(affected.e2e, affected.specs)]
      : []),
    // Last, because it replaces the builds the browser tests use.
    ...configCommands(affected.configs),
  ];
}

/**
 * The hook's environment. A browser run always starts Studio and the website,
 * whose builds contain each other's test address. It reuses builds only when
 * this commit's checks made both; an older one points at another run's port.
 */
export function commitEnvironment(affected, port) {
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
  const files = [...new Set(log.split('\n').filter(Boolean))];

  // As in a commit, no browser test reads what only production uses.
  return withoutConfigs(
    files,
    productionConfigApps(
      files,
      (file) => readGitFile(`${oldest}^`, file),
      (file) => readGitFile('HEAD', file),
    ),
  );
}

/** The specs that no earlier run passed on exactly the same files. */
export function remainingSpecs(record, tree, specs) {
  return record?.tree === tree
    ? specs.filter((spec) => !record.specs.includes(spec))
    : specs;
}

/** What passed on these files, with what earlier runs passed on them. */
export function addPassed(record, tree, specs) {
  return {
    tree,
    specs: [
      ...new Set([...(record?.tree === tree ? record.specs : []), ...specs]),
    ],
  };
}

function passedFile() {
  return readGit('rev-parse', '--git-path', 'browser-tests-passed.json');
}

function readPassed() {
  const file = passedFile();

  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

/**
 * Remembers specs that passed on the files in the index. The tests read the
 * files on disk, so nothing is remembered when those hold anything else.
 */
function rememberPassed(specs) {
  const others = [
    readGit('diff', '--name-only'),
    readGit('ls-files', '--others', '--exclude-standard'),
  ];

  if (!specs.length || others.some(Boolean)) {
    return;
  }

  writeFileSync(
    passedFile(),
    JSON.stringify(addPassed(readPassed(), readGit('write-tree'), specs)),
  );
}

/**
 * The browser tests of what a push adds. A stacked PR is not checked in CI, so
 * this is where its whole browser suite runs. It leaves out what the commit
 * hook, or a push that GitHub refused, already passed on the same files.
 */
function runPushTests(run) {
  const suites = readSuites();
  const specs = remainingSpecs(
    readPassed(),
    readGit('rev-parse', 'HEAD^{tree}'),
    selectSpecs(readUnpushedFiles(), readWorkspace(), suites),
  );

  if (!specs.length) {
    return 0;
  }

  if (readGit('status', '--porcelain', '--untracked-files=no')) {
    throw new Error(
      'Commit or stash your changes first: the browser tests run on the files on disk.',
    );
  }

  const status = runCommands(
    [browserCommand(specApps(specs, suites), specs)],
    run,
  );

  if (status === 0) {
    rememberPassed(specs);
  }

  return status;
}

const integrationScripts = ['test:integration'];
const packageScripts = ['typecheck', 'test', 'build'];

/**
 * Package checks. With `changed`, unit and integration tests run only when
 * they import a changed file: 'staged' compares with the index, as the commit
 * hook does, and a commit compares with where the branch left it, as CI does.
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
        'run',
        '--if-present',
        script,
        ...(changed && script.startsWith('test')
          ? [
              '--changed',
              ...(changed === 'staged' ? [] : [changed]),
              '--passWithNoTests',
            ]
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

function readCommitAffected() {
  const staged = readStagedFiles();
  const configs = productionConfigApps(
    staged,
    (file) => readGitFile('HEAD', file),
    (file) => readGitFile('', file),
  );
  const files = withoutConfigs(staged, configs);
  const workspace = readWorkspace();
  const suites = readSuites();
  const specs = selectSpecs(files, workspace, suites, { scope: 'claimed' });

  return {
    ...resolveAffected(files, workspace),
    configs,
    e2e: specApps(specs, suites),
    specs,
    related: runsRelatedTests(files, workspace),
  };
}

async function main() {
  const pnpm = process.env.npm_execpath;

  if (!pnpm) {
    throw new Error('Run this through pnpm, such as pnpm check:commit.');
  }

  const mode = process.argv[2];
  const affected = mode === 'commit' ? readCommitAffected() : undefined;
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
    commit: () => commitCommands(readProjects(), affected),
  };

  if (mode === 'push') {
    process.exitCode = runPushTests(
      (command) =>
        spawnSync(process.execPath, [pnpm, ...command], {
          stdio: 'inherit',
          env: { ...process.env, CI: 'true' },
        }).status,
    );

    return;
  }

  if (!Object.hasOwn(modes, mode)) {
    throw new Error(`Usage: ci.mjs <${Object.keys(modes).join('|')}|push>`);
  }

  const commands = modes[mode]();
  const env = affected
    ? {
        ...process.env,
        ...commitEnvironment(affected, await findBrowserPort(browserWorkers())),
      }
    : process.env;

  process.exitCode = runCommands(
    commands,
    (command) =>
      spawnSync(process.execPath, [pnpm, ...command], { stdio: 'inherit', env })
        .status,
  );

  if (affected && process.exitCode === 0) {
    rememberPassed(affected.specs);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
