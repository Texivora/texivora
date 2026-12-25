import { execFileSync, spawnSync } from 'node:child_process';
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
 * affects, chosen by the same rules. Browser tests run here even for a
 * stacked PR, whose CI run skips them until it targets main.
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

  // Polish tests cover interface details and run locally with pnpm test:e2e.
  // Paths, not names: a name also matches longer ones, such as editor.spec.ts
  // matching workspace-editor.spec.ts. Playwright reads them before options.
  return [
    'test:e2e',
    ...specs.map((spec) => `tests/e2e/${spec}`),
    '--grep-invert',
    '@polish',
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
  const specs = selectSpecs(files, workspace, suites);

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

  if (!Object.hasOwn(modes, mode)) {
    throw new Error(`Usage: ci.mjs <${Object.keys(modes).join('|')}>`);
  }

  const commands = modes[mode]();
  const env =
    mode === 'commit'
      ? {
          ...process.env,
          ...commitEnvironment(
            readCommitAffected(),
            await findBrowserPort(browserWorkers()),
          ),
        }
      : process.env;

  process.exitCode = runCommands(
    commands,
    (command) =>
      spawnSync(process.execPath, [pnpm, ...command], { stdio: 'inherit', env })
        .status,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
