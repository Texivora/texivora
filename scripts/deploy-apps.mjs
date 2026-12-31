// Deploys the apps in APPS from one machine, checks that each one answers and
// records what it runs in its deployed/<app> tag.
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Runs a command and gives what it printed, so apps don't mix their lines. */
function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args);
    const lines = [];
    child.stdout.on('data', (data) => lines.push(data));
    child.stderr.on('data', (data) => lines.push(data));
    child.on('error', (error) => resolve({ ok: false, text: error.message }));
    child.on('close', (code) =>
      resolve({ ok: code === 0, text: Buffer.concat(lines).toString() }),
    );
  });
}

async function deployApp(app, runCommand) {
  for (const command of [
    [process.execPath, 'scripts/deploy.mjs', app],
    [process.execPath, 'scripts/smoke.mjs', app],
    ['git', 'tag', '--force', `deployed/${app}`],
    ['git', 'push', '--force', 'origin', `refs/tags/deployed/${app}`],
  ]) {
    const { ok, text } = await runCommand(command[0], command.slice(1));
    console.log(
      `::group::${app}: ${command.slice(1).join(' ')}\n${text}\n::endgroup::`,
    );

    if (!ok) {
      console.log(`::error::${app} was not deployed: ${command.join(' ')}`);

      return false;
    }
  }

  return true;
}

/**
 * The LaTeX Worker goes first, because Studio can't be deployed with a binding
 * to a Worker that isn't there. Then Studio, so its migrations are there before
 * the sites Worker reads them and the website never links to a page that does
 * not exist yet. One that fails doesn't stop the others, and is tried again by
 * the next run.
 */
export async function deployApps(apps, runCommand = run) {
  const results = [];

  for (const together of [['latex'], ['studio'], ['sites', 'website']]) {
    results.push(
      ...(await Promise.all(
        together
          .filter((app) => apps.includes(app))
          .map((app) => deployApp(app, runCommand)),
      )),
    );
  }

  return results.every(Boolean);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const recorded = execFileSync(
    'git',
    ['ls-remote', 'origin', 'refs/tags/deployed/*'],
    { encoding: 'utf8' },
  );
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim();
  // A retry gets the list of the first try, which may have deployed some.
  const apps = JSON.parse(process.env.APPS).filter(
    (app) => !recorded.includes(`${commit}\trefs/tags/deployed/${app}\n`),
  );

  process.exitCode = (await deployApps(apps)) ? 0 : 1;
}
