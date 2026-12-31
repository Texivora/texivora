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
// A PR runs only what its changes affect. Whatever is about to be deployed runs
// everything once, on main, before the release.
// Deployments independently compare each app with its deployed/<app> tag.
// `affected.mjs pending <from> <to>` prints the apps a version PR will redeploy.
// `affected.mjs deploy` prints the apps to deploy from the current commit.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { basics, coverage } from '../tests/e2e/coverage.mjs';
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
    } else if (
      /^scripts\/(browser[^/]*|check-browser)\.mjs$|^\.github\/workflows\/ci\.yml$/.test(
        file,
      )
    ) {
      // They start the browser tests, so some have to run.
      apps.forEach((app) => e2e.add(app));
    } else if (/^(scripts|\.github|\.githooks)\//.test(file)) {
      // They have tests of their own, which always run.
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
 * Whether unit and integration tests can be chosen from their imports. Tests
 * read migrations, their own configs and root files in other ways, so any of
 * those runs every test. A manifest or style changes nothing by itself: what
 * uses it is a module, which changes too.
 */
export function runsRelatedTests(files, workspace) {
  return (
    files !== undefined &&
    files.every(
      (file) =>
        inertFile.test(file) ||
        /^(tests\/e2e|scripts|\.github|\.githooks)\//.test(file) ||
        (/\.([cm]?[jt]sx?|css)$|\/(package|tsconfig[^/]*)\.json$/.test(file) &&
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
 * One that no spec of an affected app claims runs that app's basics instead.
 * Unit tests never run browser specs.
 */
export function selectSpecs(
  files,
  workspace,
  suites,
  { claims = coverage, always = basics } = {},
) {
  const selected = new Set();
  const appOf = (spec) =>
    Object.keys(suites).find((app) => suites[app].includes(spec));

  for (const file of files) {
    const spec = /^tests\/e2e\/([^/]+\.spec\.ts)$/.exec(file)?.[1];

    if (spec) {
      if (appOf(spec)) {
        selected.add(spec);
      }

      continue;
    }

    // They only say which specs run, and where.
    if (/^tests\/e2e\/(coverage|durations)\.mjs$/.test(file)) {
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
      if (!claimed.some((candidate) => appOf(candidate) === app)) {
        for (const candidate of always[app]) {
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
    part: `${index + 1} of ${count}`,
    specs: shard.specs,
  }));
}

/** The changed files that the usual checks are for. */
export function withoutConfigs(files, configs) {
  return files?.filter(
    (file) => !configs.some((app) => file === `apps/${app}/wrangler.jsonc`),
  );
}

/**
 * Whether the lockfile gives a package other dependencies than before. The rest
 * of it repeats the manifests, which say themselves whom they affect.
 */
export function changesDependencies(before, after) {
  const [old, now] = [before, after].map((text) => {
    const lines = text.replaceAll('\r\n', '\n');
    const start = lines.indexOf('\nimporters:');
    const end = lines.indexOf('\npackages:');

    return start < 0 || end < start
      ? undefined
      : lines.slice(0, start) + lines.slice(end).trimEnd();
  });

  return old === undefined || old !== now;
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

/** Fails closed: a lockfile that can't be read has other dependencies. */
function readsOtherDependencies(base) {
  try {
    return changesDependencies(
      readGitFile(base, 'pnpm-lock.yaml'),
      readFileSync('pnpm-lock.yaml', 'utf8'),
    );
  } catch {
    return true;
  }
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
  const checked = withoutConfigs(files, configs)?.filter(
    (file) => file !== 'pnpm-lock.yaml' || readsOtherDependencies(compared),
  );
  const suites = readSuites();
  // The current tree must match a successful main validation except for metadata.
  // This does not trust a release branch name or an unvalidated parent commit.
  const isValidated =
    isReleaseMetadataOnly(
      validatedFiles,
      workspace,
      (file) => readGitFile(validatedRef, file),
      (file) => readFileSync(file, 'utf8'),
    ) &&
    isReleaseMetadataOnly(
      files,
      workspace,
      (file) => readGitFile(base, file),
      (file) => readFileSync(file, 'utf8'),
    );
  const affected = resolveAffected(checked, workspace);
  // Nobody can tell what changed, or it is about to be deployed.
  const isWhole =
    checked === undefined ||
    (!process.env.BASE_SHA && affected.deploy.length > 0);
  const result = {
    ...(isWhole ? resolveAffected(undefined, workspace) : affected),
    configs,
    specs: isWhole
      ? Object.values(suites).flat()
      : selectSpecs(checked, workspace, suites),
    since:
      !isWhole && runsRelatedTests(checked, workspace)
        ? readMergeBase(base)
        : '',
  };

  if (isValidated) {
    result.packages = [];
    result.specs = [];
  }

  result.e2e = specApps(result.specs, suites);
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
