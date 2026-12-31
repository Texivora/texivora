// Prints, as GitHub Actions outputs, what a change affects:
//   packages  packages to check (changed ones and the packages that depend on them)
//   e2e       browser projects to run
//   specs     browser spec files to run, chosen file by file (see selectSpecs)
//   shards    those spec files, shared between machines (see shardSpecs)
//   since     the commit unit and integration tests compare with to run only
//             the tests that import a changed file; empty runs them all
//   configs   apps whose Worker config changed only for production, to try out
//             with a dry run instead of the checks above
//   deploy    apps to deploy
// BASE_SHA scopes PR validation; otherwise validated/main is the baseline.
//   stacked   whether the PR is on top of another one, which runs nothing until
//             it targets main
// Browser tests run once per change: a merge to main reuses its PR's browser run
// when the merged tree is exactly the tested PR head, even after a failed main
// run. The PR must have run whole suites, because main never runs less.
// Deployments independently compare each app with its deployed/<app> tag.
// `affected.mjs pending <from> <to>` prints the apps a version PR will redeploy.
// `affected.mjs deploy` prints the apps to deploy from the current commit.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { coverage } from '../tests/e2e/coverage.mjs';
import { durations } from '../tests/e2e/durations.mjs';
import { projectFolders } from './tag-releases.mjs';
import { productionConfigApps } from './worker-config.mjs';

const apps = ['studio', 'website'];
// Deployed in this order: Studio has a binding to the LaTeX Worker and applies
// migrations, and the website links to Studio. The LaTeX and sites Workers have
// no browser tests of their own.
const deployable = ['latex', 'studio', 'sites', 'website'];
const validatedRef = 'refs/tags/validated/main';

export function readWorkspace() {
  const directories = projectFolders
    .filter((root) => existsSync(root))
    .flatMap((root) => readdirSync(root).map((name) => `${root}/${name}`));

  const workspace = directories
    .filter((directory) => existsSync(`${directory}/package.json`))
    .map((directory) => {
      const manifest = JSON.parse(
        readFileSync(`${directory}/package.json`, 'utf8'),
      );

      return {
        directory,
        name: manifest.name,
        dependencies: Object.keys({
          ...manifest.dependencies,
          ...manifest.devDependencies,
        }),
      };
    });

  // The backend and Studio, which depends on it, find plugins by their files, so
  // no manifest names them. Those in `plugins/ui` are only used by others.
  const included = workspace
    .filter(({ directory }) => /^plugins\/[^/]+$/.test(directory))
    .map(({ name }) => name);

  return workspace.map((project) =>
    project.name === '@texivora/backend'
      ? { ...project, dependencies: [...project.dependencies, ...included] }
      : project,
  );
}

export function resolveAffected(files, workspace) {
  const everything = workspace.map(({ name }) => name);
  const checked = new Set();
  const shipped = new Set();
  const e2e = new Set();

  function addWithDependents(target, name) {
    if (target.has(name)) {
      return;
    }

    target.add(name);

    for (const candidate of workspace) {
      if (candidate.dependencies.includes(name)) {
        addWithDependents(target, candidate.name);
      }
    }
  }

  for (const file of files ?? ['unknown']) {
    const owner = workspace.find(({ directory }) =>
      file.startsWith(`${directory}/`),
    );
    const isInert = inertFile.test(file);

    if (isInert) {
      continue;
    }

    if (owner) {
      addWithDependents(checked, owner.name);

      if (!/\/tests?\/|\/vitest\.[^/]*config\.ts$/.test(file)) {
        addWithDependents(shipped, owner.name);
      }
    } else if (/^tests\/e2e\/website\./.test(file)) {
      e2e.add('website');
    } else if (/^tests\/e2e\//.test(file)) {
      e2e.add('studio');
    } else if (/^playwright\.config\.ts$/.test(file)) {
      apps.forEach((app) => e2e.add(app));
    } else if (/^scripts\/(setup-local|test-integration)\.mjs$/.test(file)) {
      addWithDependents(checked, '@texivora/backend');
    } else if (/^(scripts|\.github)\//.test(file)) {
      everything.forEach((name) => checked.add(name));
    } else {
      // Root files such as the lockfile can change any build. The LaTeX Worker
      // uses no packages, and its image takes minutes to make.
      everything.forEach((name) => {
        checked.add(name);

        if (file === 'unknown' || name !== '@texivora/latex') {
          shipped.add(name);
        }
      });
    }
  }

  for (const app of apps) {
    if (checked.has(`@texivora/${app}`)) {
      e2e.add(app);
    }
  }

  // Studio's browser tests publish sites and open them through the Worker.
  if (checked.has('@texivora/sites')) {
    e2e.add('studio');
  }

  return {
    packages: everything.filter((name) => checked.has(name)),
    e2e: apps.filter((app) => e2e.has(app)),
    deploy: deployable.filter((app) => shipped.has(`@texivora/${app}`)),
  };
}

const inertFile =
  /^\.changeset\/|\.md$|^docs\/|^\.github\/workflows\/(?!ci\.yml$)|^\.agents\/|^\.claude\/|^\.vscode\/|^(jfdevelops|biome)\.json$|^eslint\.config\.js$|^\.env\.example$|^\.gitignore$/;

/**
 * Whether unit and integration tests can be chosen from their imports: every
 * changed file that matters is a script module inside a package, which a
 * test's import graph can reach. Migrations, styles, manifests and root files
 * are read in other ways, so any of them runs every test.
 */
export function runsRelatedTests(files, workspace) {
  return (
    files !== undefined &&
    files.every(
      (file) =>
        inertFile.test(file) ||
        /^tests\/e2e\//.test(file) ||
        (/\.[cm]?[jt]sx?$/.test(file) &&
          !/(^|\/)(vite|vitest)\.[^/]*config\.ts$/.test(file) &&
          workspace.some(({ directory }) => file.startsWith(`${directory}/`))),
    )
  );
}

/** The spec files of each browser project, as playwright.config.ts splits them. */
export function readSuites() {
  const specs = readdirSync('tests/e2e')
    .filter((file) => file.endsWith('.spec.ts'))
    .sort();

  return {
    studio: specs.filter((spec) => spec !== 'website.spec.ts'),
    website: specs.filter((spec) => spec === 'website.spec.ts'),
  };
}

/**
 * The browser specs a change needs, file by file. A spec file runs when it
 * changes, and a source file runs every spec that claims it in coverage.mjs.
 * Unit tests never run browser specs. The scope says when a source file also
 * runs the whole suite of each app it affects:
 *   chosen  when no spec of that app claims it, for a PR and before a push
 *   whole   always, on main, so a wrong claim is found before a deploy
 */
export function selectSpecs(
  files,
  workspace,
  suites,
  { claims = coverage, scope = 'chosen' } = {},
) {
  const selected = new Set();
  const appOf = (spec) =>
    Object.keys(suites).find((app) => suites[app].includes(spec));

  for (const file of files ?? ['unknown']) {
    const spec = /^tests\/e2e\/([^/]+\.spec\.ts)$/.exec(file)?.[1];

    if (spec) {
      if (appOf(spec)) {
        selected.add(spec);
      }

      continue;
    }

    if (
      workspace.some(({ directory }) => file.startsWith(`${directory}/`)) &&
      /\/tests?\/|\.test\.[cm]?[jt]sx?$|\/vitest\.[^/]*config\.ts$/.test(file)
    ) {
      continue;
    }

    const apps = /^tests\/e2e\//.test(file)
      ? Object.keys(suites)
      : resolveAffected([file], workspace).e2e;
    const claimed = Object.keys(claims).filter((candidate) =>
      claims[candidate].some((pattern) => path.matchesGlob(file, pattern)),
    );

    for (const candidate of claimed) {
      if (appOf(candidate)) {
        selected.add(candidate);
      }
    }

    for (const app of apps) {
      if (
        scope === 'whole' ||
        !claimed.some((candidate) => appOf(candidate) === app)
      ) {
        for (const candidate of suites[app]) {
          selected.add(candidate);
        }
      }
    }
  }

  return Object.values(suites)
    .flat()
    .filter((spec) => selected.has(spec));
}

/** The apps whose browser projects hold the chosen specs. */
export function specApps(specs, suites) {
  return Object.keys(suites).filter((app) =>
    suites[app].some((spec) => specs.includes(spec)),
  );
}

// Test seconds for one machine. Its two workers share them, so they take about
// half as long, after a setup of up to a minute that every machine repeats.
const shardSeconds = 125;
const maxShards = 6;
const unknownSeconds = 20;

/**
 * Splits the chosen specs between as few machines as finish in time, each spec
 * going to the machine with the least to do, longest first.
 */
export function shardSpecs(specs, suites, seconds = durations) {
  const secondsOf = (spec) => seconds[spec] ?? unknownSeconds;
  const total = specs.reduce((sum, spec) => sum + secondsOf(spec), 0);
  const count = Math.min(
    specs.length,
    maxShards,
    Math.max(1, Math.ceil(total / shardSeconds)),
  );
  const whole = specApps(specs, suites).every((app) =>
    suites[app].every((spec) => specs.includes(spec)),
  );
  const shards = Array.from({ length: count }, () => ({
    specs: [],
    seconds: 0,
  }));

  for (const spec of specs.toSorted(
    (left, right) => secondsOf(right) - secondsOf(left),
  )) {
    const lightest = shards.reduce((least, shard) =>
      shard.seconds < least.seconds ? shard : least,
    );
    lightest.specs.push(spec);
    lightest.seconds += secondsOf(spec);
  }

  return shards.map((shard, index) => ({
    apps: specApps(shard.specs, suites),
    // Part of the check's name. testedApps reads only the parts of whole suites.
    part: `${index + 1} of ${count}${whole ? '' : ', selected'}`,
    specs: shard.specs,
  }));
}

/** The changed files that the usual checks are for. */
export function withoutConfigs(files, configs) {
  return files?.filter(
    (file) => !configs.some((app) => file === `apps/${app}/wrangler.jsonc`),
  );
}

/** A PR stacked on another PR runs checks once it targets main. */
export function isStackedLayer(baseRef) {
  return Boolean(baseRef) && baseRef !== 'main';
}

/**
 * The apps whose whole browser suites passed, which each check names. A machine
 * runs only part of the specs, so its check counts once every other part of the
 * same workflow run (GitHub's check suite) passed.
 */
export function testedApps(checks) {
  const runs = new Map();

  for (const { name, conclusion, suite } of checks) {
    const [, apps, part, count] =
      /^Browser tests \((.+)\) (\d+) of (\d+)$/.exec(name) ?? [];

    if (apps && conclusion === 'success') {
      const run = runs.get(suite) ?? { count, parts: new Map() };
      run.parts.set(part, apps.split(', '));
      runs.set(suite, run);
    }
  }

  const complete = [...runs.values()].filter(
    ({ count, parts }) => parts.size === Number(count),
  );

  return [
    ...new Set(complete.flatMap(({ parts }) => [...parts.values()].flat())),
  ];
}

/**
 * A merge to main needs no second browser run when the merge changed nothing
 * beyond the PR head, and that head passed browser tests for every app main
 * still needs tested. Main itself may have failed before: its tree was never
 * better tested than this one.
 */
export function reusesTestedMerge({ parents, isSame, needed, tested }) {
  return (
    parents.length === 2 &&
    isSame &&
    needed.every((app) => tested.includes(app))
  );
}

// Apps that a pending version PR redeploys are announced after it merges.
export function announcedApps(deployed, pending) {
  return deployed.filter((app) => !pending.includes(app));
}

// Fail closed: only generated release metadata may bypass runtime validation.
// Lockfile content, dependency ranges, scripts and workflow changes still run CI.
export function isReleaseMetadataOnly(files, workspace, readBefore, readAfter) {
  if (!files) {
    return false;
  }

  try {
    return files.every((file) => {
      if (/^\.changeset\/[^/]+\.md$/.test(file)) {
        return true;
      }

      // What Studio tells people about a new version. It is only text.
      if (file === 'apps/studio/release-notes.json') {
        return Array.isArray(JSON.parse(readAfter(file)));
      }

      if (file === 'pnpm-lock.yaml') {
        return (
          readBefore(file).replaceAll('\r\n', '\n').trimEnd() ===
          readAfter(file).replaceAll('\r\n', '\n').trimEnd()
        );
      }

      const project = workspace.find(
        ({ directory }) =>
          file === `${directory}/package.json` ||
          file === `${directory}/CHANGELOG.md`,
      );

      if (!project) {
        return false;
      }

      if (file.endsWith('/CHANGELOG.md')) {
        return true;
      }

      const { version: beforeVersion, ...before } = JSON.parse(
        readBefore(file),
      );
      const { version: afterVersion, ...after } = JSON.parse(readAfter(file));
      const version =
        /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

      return (
        typeof beforeVersion === 'string' &&
        typeof afterVersion === 'string' &&
        version.test(beforeVersion) &&
        version.test(afterVersion) &&
        isDeepStrictEqual(before, after)
      );
    });
  } catch {
    return false;
  }
}

/** A file as it was at a commit, or as it is staged when `ref` is empty. */
export function readGitFile(ref, file) {
  return execFileSync('git', ['show', `${ref}:${file}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function readGit(...args) {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

/**
 * Whether CI already passed for exactly these files, given the CI runs of the
 * merged PR head. A run that was started by hand compared the head with what
 * `main` had validated, so it left nothing out. The run of a PR only compared it
 * with `main`, so that has to have been validated itself.
 */
export function passedWhole({ checks, runs, isBaseValidated }) {
  const passed = new Set(
    checks
      .filter(
        ({ name, conclusion }) =>
          name === 'CI passed' && conclusion === 'success',
      )
      .map(({ suite }) => suite),
  );

  return runs.some(
    ({ event, suite }) =>
      passed.has(suite) &&
      (event === 'workflow_dispatch' ||
        (event === 'pull_request' && isBaseValidated)),
  );
}

function readApi(path, filter) {
  return JSON.parse(
    execFileSync(
      'gh',
      ['api', `repos/${process.env.GITHUB_REPOSITORY}/${path}`, '--jq', filter],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ),
  );
}

function readChecks(commit) {
  return readApi(
    `commits/${commit}/check-runs?per_page=100`,
    '[.check_runs[] | {name, conclusion, suite: .check_suite.id}]',
  );
}

// Fails closed, as below. Browser tests have a rule of their own there, because
// a PR can have run only some of them.
/**
 * Whether merging a PR head gave the files that its checks ran with. `main` can
 * have the versions of an earlier release besides, which nothing tests.
 */
function mergesAsTested(head) {
  return head !== '' && addsOnlyMetadata(head, 'HEAD');
}

function mergeAlreadyPassed() {
  const [base, head = '', ...others] = readGit('rev-parse', 'HEAD^@').split(
    '\n',
  );

  if (others.length > 0 || !mergesAsTested(head)) {
    return false;
  }

  try {
    return passedWhole({
      checks: readChecks(head),
      runs: readApi(
        `actions/workflows/ci.yml/runs?head_sha=${head}&per_page=100`,
        '[.workflow_runs[] | {event, suite: .check_suite_id}]',
      ),
      isBaseValidated:
        base === readGit('rev-parse', `${validatedRef}^{commit}`),
    });
  } catch {
    return false;
  }
}

// Fails closed: anything unreadable means the merge is tested again.
function mergeAlreadyTested(needed) {
  const parents = readGit('rev-parse', 'HEAD^@').split('\n').filter(Boolean);
  const merge = {
    parents,
    isSame: mergesAsTested(parents[1] ?? ''),
    needed,
    tested: needed,
  };

  // Ask GitHub only once the commits themselves qualify.
  if (!reusesTestedMerge(merge)) {
    return false;
  }

  try {
    merge.tested = testedApps(readChecks(parents[1]));
  } catch {
    return false;
  }

  return reusesTestedMerge(merge);
}

// Where a branch left its base; empty when it cannot be read, so every test runs.
function readMergeBase(base) {
  try {
    return execFileSync('git', ['merge-base', base, 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

// Undefined means the base cannot be compared, so everything is affected.
function readChangedFiles(base, separator, head = 'HEAD') {
  if (!base || /^0+$/.test(base)) {
    return undefined;
  }

  try {
    return execFileSync(
      'git',
      ['diff', '--name-only', '--no-renames', `${base}${separator}${head}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
      .split('\n')
      .filter(Boolean);
  } catch {
    return undefined;
  }
}

// The version merge deploys what the version PR changes after this run's
// deployed/<app> tags. An unreadable diff defers nothing, so no deploy goes
// unannounced; at worst a deploy is announced twice.
function printPendingDeploys(from, to) {
  const files = readChangedFiles(from, '..', to);
  const pending = files ? resolveAffected(files, readWorkspace()).deploy : [];

  console.log(`pending_deploys=${JSON.stringify(pending)}`);
}

/** Deployment retries use their own baselines, independently of validation. */
function readDeploys(workspace) {
  return deployable.filter((app) =>
    resolveAffected(
      readChangedFiles(`refs/tags/deployed/${app}`, '..'),
      workspace,
    ).deploy.includes(app),
  );
}

/** Whether a commit only adds release metadata to another one. */
export function addsOnlyMetadata(from, to) {
  return isReleaseMetadataOnly(
    readChangedFiles(from, '..', to),
    readWorkspace(),
    (file) => readGitFile(from, file),
    (file) => readGitFile(to, file),
  );
}

function main() {
  if (process.argv[2] === 'deploy') {
    console.log(`deploy=${JSON.stringify(readDeploys(readWorkspace()))}`);

    return;
  }

  if (process.argv[2] === 'pending') {
    printPendingDeploys(process.argv[3], process.argv[4]);

    return;
  }

  const workspace = readWorkspace();
  const base = process.env.BASE_SHA || validatedRef;
  const separator = process.env.BASE_SHA ? '...' : '..';
  const files = readChangedFiles(base, separator);
  const validatedFiles = readChangedFiles(validatedRef, '..');
  const compared = process.env.BASE_SHA ? readMergeBase(base) : base;
  const configs = compared
    ? productionConfigApps(
        files,
        (file) => readGitFile(compared, file),
        (file) => readFileSync(file, 'utf8'),
      )
    : [];
  const checked = withoutConfigs(files, configs);
  const result = { ...resolveAffected(checked, workspace), configs };
  const suites = readSuites();
  result.specs = selectSpecs(checked, workspace, suites, {
    scope: process.env.BASE_SHA ? 'chosen' : 'whole',
  });
  result.e2e = specApps(result.specs, suites);
  result.since = runsRelatedTests(checked, workspace)
    ? readMergeBase(base)
    : '';
  const releaseOnly = isReleaseMetadataOnly(
    validatedFiles,
    workspace,
    (file) => readGitFile(validatedRef, file),
    (file) => readFileSync(file, 'utf8'),
  );

  // The current tree must match a successful main validation except for metadata.
  // This does not trust a release branch name or an unvalidated parent commit.
  if (
    releaseOnly &&
    isReleaseMetadataOnly(
      files,
      workspace,
      (file) => readGitFile(base, file),
      (file) => readFileSync(file, 'utf8'),
    )
  ) {
    result.packages = [];
    result.e2e = [];
    result.specs = [];
  }

  result.stacked = isStackedLayer(process.env.PR_BASE_REF);

  if (result.stacked) {
    console.error('Stacked PR: checks run once it targets main.');
    result.packages = [];
    result.configs = [];
    result.e2e = [];
    result.specs = [];
  } else if (
    process.env.GITHUB_EVENT_NAME === 'push' &&
    result.e2e.length > 0 &&
    mergeAlreadyTested(result.e2e)
  ) {
    console.error('The merged PR head already passed browser tests.');
    result.e2e = [];
    result.specs = [];
  }

  if (
    process.env.GITHUB_EVENT_NAME === 'push' &&
    result.packages.length + result.configs.length > 0 &&
    mergeAlreadyPassed()
  ) {
    console.error('The merged PR head already passed the checks.');
    result.packages = [];
    result.configs = [];
  }

  result.shards = shardSpecs(result.specs, suites);
  result.deploy = readDeploys(workspace);

  for (const [key, value] of Object.entries(result)) {
    console.log(`${key}=${JSON.stringify(value)}`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
