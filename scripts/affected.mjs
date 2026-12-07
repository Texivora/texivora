// Prints, as GitHub Actions outputs, what a change affects:
//   packages  packages to check (changed ones and the packages that depend on them)
//   e2e       browser test runs, each one app and its share of the tests
//   deploy    apps to deploy
// BASE_SHA compares everything with one commit. Without it, each app is compared
// with its own deployed/<app> tag, so a failed deploy is retried by the next push.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const apps = ['studio', 'website'];
// How many machines share each app's browser tests.
const browserMachines = { studio: 3, website: 1 };

function readWorkspace() {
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
      /^\.changeset\/|\.md$|^docs\/|^\.github\/workflows\/(?!ci\.yml$)|^\.agents\/|^\.claude\/|^\.vscode\/|^(jfdevelops|biome)\.json$|^eslint\.config\.js$|^compose\.yaml$|^\.env\.example$|^\.gitignore$/.test(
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

  return {
    packages: everything.filter((name) => checked.has(name)),
    e2e: apps.filter((app) => e2e.has(app)),
    deploy: apps.filter((app) => shipped.has(`@texivora/${app}`)),
  };
}

export function planBrowserRuns(e2e) {
  return e2e.flatMap((app) =>
    Array.from({ length: browserMachines[app] }, (_, index) => ({
      app,
      shard: `${index + 1}/${browserMachines[app]}`,
    })),
  );
}

// Undefined means the base cannot be compared, so everything is affected.
function readChangedFiles(base, separator) {
  if (!base || /^0+$/.test(base)) {
    return undefined;
  }

  try {
    return execFileSync(
      'git',
      ['diff', '--name-only', '--no-renames', `${base}${separator}HEAD`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
      .split('\n')
      .filter(Boolean);
  } catch {
    return undefined;
  }
}

function main() {
  const workspace = readWorkspace();
  let result;

  if (process.env.BASE_SHA) {
    result = resolveAffected(
      readChangedFiles(process.env.BASE_SHA, '...'),
      workspace,
    );
  } else {
    const perApp = apps.map((app) => ({
      app,
      affected: resolveAffected(
        readChangedFiles(`refs/tags/deployed/${app}`, '..'),
        workspace,
      ),
    }));
    result = {
      packages: workspace
        .map(({ name }) => name)
        .filter((name) =>
          perApp.some(({ affected }) => affected.packages.includes(name)),
        ),
      e2e: apps.filter((app) =>
        perApp.some(({ affected }) => affected.e2e.includes(app)),
      ),
      deploy: perApp
        .filter(({ app, affected }) => affected.deploy.includes(app))
        .map(({ app }) => app),
    };
  }

  const outputs = { ...result, e2e: planBrowserRuns(result.e2e) };

  for (const [key, value] of Object.entries(outputs)) {
    console.log(`${key}=${JSON.stringify(value)}`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
