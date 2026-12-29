import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { IncludedPlugin } from '../src/services/included-plugins';
import {
  includedRelease,
  releasesAfter,
} from '../src/services/included-releases';

// Works out the versions of the plugins that projects can install, and writes
// them to each one's `releases.json`. The commit hook runs it. With `--check`,
// it only says which files are out of date.
const isCheck = process.argv.includes('--check');

process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));

function git(...args: string[]) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

/**
 * The commit with every version that was released: where the branch left main.
 * CI on main itself says what main was before the push.
 */
function releasedCommit() {
  const { PREVIOUS_MAIN: previous } = process.env;
  const left = git('merge-base', 'origin/main', 'HEAD');

  return previous && left === git('rev-parse', 'HEAD') ? previous : left;
}

const base = releasedCommit();

function parseReleases(text: string) {
  return includedRelease.array().parse(JSON.parse(text));
}

function readReleased(file: string) {
  return git('ls-tree', '--name-only', base, file)
    ? parseReleases(git('show', `${base}:${file}`))
    : undefined;
}

/** Whether anything in this folder is not what main has. */
function isChanged(directory: string) {
  return (
    git('diff', '--name-only', base, '--', directory) !== '' ||
    git('ls-files', '--others', '--exclude-standard', '--', directory) !== ''
  );
}

const outdated: string[] = [];

for (const folder of readdirSync('plugins')) {
  const source = `plugins/${folder}/src`;
  const file = `plugins/${folder}/releases.json`;

  if (!existsSync(`${source}/included.ts`)) {
    continue;
  }

  const { included }: { included: IncludedPlugin } = await import(
    pathToFileURL(`${source}/included.ts`).href
  );
  const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  const released = readReleased(file);
  const releases = releasesAfter(included, {
    released,
    // Not read otherwise: after a rebase it can have both sides of a conflict.
    written: !released && before ? parseReleases(before) : undefined,
    hasNewCode: isChanged(source),
  });
  const after = `${JSON.stringify(releases, undefined, 2)}\n`;

  if (before === after) {
    continue;
  }

  outdated.push(file);

  if (!isCheck) {
    writeFileSync(file, after);
    console.log(`${included.plugin.name} is now ${releases[0]?.version}.`);
  }
}

if (isCheck && outdated.length) {
  console.error(
    `Run pnpm plugins:release and commit ${outdated.join(' and ')}.`,
  );
  process.exitCode = 1;
}
