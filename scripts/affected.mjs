// Prints, as GitHub Actions outputs, what a change affects:
//   packages  packages to check (changed ones and the packages that depend on them)
//   e2e       browser projects to run together on one machine
//   deploy    apps to deploy
// BASE_SHA scopes PR validation; otherwise validated/main is the baseline.
// Browser tests run once per change: a PR stacked on another branch skips them
// until it targets main, and a merge to main reuses its PR's browser run when
// the merged tree is exactly the tested PR head, even after a failed main run.
// Deployments independently compare each app with its deployed/<app> tag.
// `affected.mjs pending <from> <to>` prints the apps a version PR will redeploy.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const apps = ['studio', 'website'];
// Deployed in this order: Studio applies migrations first, and the website
// links to Studio. The sites Worker has no browser tests of its own.
const deployable = ['studio', 'sites', 'website'];
const validatedRef = 'refs/tags/validated/main';

export function readWorkspace() {
  const directories = ['apps', 'packages', 'plugins']
    .filter((root) => existsSync(root))
    .flatMap((root) => readdirSync(root).map((name) => `${root}/${name}`));

  return directories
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
    const isInert =
      /^\.changeset\/|\.md$|^docs\/|^\.github\/workflows\/(?!ci\.yml$)|^\.agents\/|^\.claude\/|^\.vscode\/|^(jfdevelops|biome)\.json$|^eslint\.config\.js$|^\.env\.example$|^\.gitignore$/.test(
        file,
      );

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
      // Root files such as the lockfile can change any build.
      everything.forEach((name) => {
        checked.add(name);
        shipped.add(name);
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

  // The website's browser tests open Studio's sign-in and follow its link back.
  if (e2e.has('studio')) {
    e2e.add('website');
  }

  return {
    packages: everything.filter((name) => checked.has(name)),
    e2e: apps.filter((app) => e2e.has(app)),
    deploy: deployable.filter((app) => shipped.has(`@texivora/${app}`)),
  };
}

/** A PR stacked on another PR runs browser tests once it targets main. */
export function isStackedLayer(baseRef) {
  return Boolean(baseRef) && baseRef !== 'main';
}

/** The apps whose browser tests passed, which each check names. */
export function testedApps(checks) {
  return checks
    .filter(({ conclusion }) => conclusion === 'success')
    .flatMap(
      ({ name }) =>
        name.match(/^Browser tests \((.+)\)$/)?.[1].split(', ') ?? [],
    );
}

/**
 * A merge to main needs no second browser run when the merge changed nothing
 * beyond the PR head, and that head passed browser tests for every app main
 * still needs tested. Main itself may have failed before: its tree was never
 * better tested than this one.
 */
export function reusesTestedMerge({ parents, tree, headTree, needed, tested }) {
  return (
    parents.length === 2 &&
    tree === headTree &&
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

function readGitFile(ref, file) {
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

// Fails closed: anything unreadable means the merge is tested again.
function mergeAlreadyTested(needed) {
  const parents = readGit('rev-parse', 'HEAD^@').split('\n').filter(Boolean);
  const merge = {
    parents,
    tree: readGit('rev-parse', 'HEAD^{tree}'),
    headTree: parents[1] ? readGit('rev-parse', `${parents[1]}^{tree}`) : '',
    needed,
    tested: needed,
  };

  // Ask GitHub only once the commits themselves qualify.
  if (!merge.tree || !reusesTestedMerge(merge)) {
    return false;
  }

  try {
    merge.tested = testedApps(
      JSON.parse(
        execFileSync(
          'gh',
          [
            'api',
            `repos/${process.env.GITHUB_REPOSITORY}/commits/${parents[1]}/check-runs?per_page=100`,
            '--jq',
            '[.check_runs[] | {name, conclusion}]',
          ],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
        ),
      ),
    );
  } catch {
    return false;
  }

  return reusesTestedMerge(merge);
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

function main() {
  if (process.argv[2] === 'pending') {
    printPendingDeploys(process.argv[3], process.argv[4]);

    return;
  }

  const workspace = readWorkspace();
  const base = process.env.BASE_SHA || validatedRef;
  const separator = process.env.BASE_SHA ? '...' : '..';
  const files = readChangedFiles(base, separator);
  const validatedFiles = readChangedFiles(validatedRef, '..');
  const result = resolveAffected(files, workspace);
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
  }

  if (isStackedLayer(process.env.PR_BASE_REF)) {
    console.error('Stacked PR: browser tests run once it targets main.');
    result.e2e = [];
  } else if (
    process.env.GITHUB_EVENT_NAME === 'push' &&
    result.e2e.length > 0 &&
    mergeAlreadyTested(result.e2e)
  ) {
    console.error('The merged PR head already passed browser tests.');
    result.e2e = [];
  }

  // Deployment retries use their own baselines, independently of validation.
  result.deploy = deployable.filter((app) =>
    resolveAffected(
      readChangedFiles(`refs/tags/deployed/${app}`, '..'),
      workspace,
    ).deploy.includes(app),
  );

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
