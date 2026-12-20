import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Changesets in the order they were committed, so versions follow history.
// Ones that are not committed yet come last.
export function orderChangesets(pending, committed) {
  const latest = new Map(committed.map((file, index) => [file, index]));

  return pending.toSorted(
    (left, right) =>
      (latest.get(left) ?? Infinity) - (latest.get(right) ?? Infinity) ||
      left.localeCompare(right),
  );
}

// Changesets gives a package one bump for everything pending, however many
// changes that is. Applying one changeset at a time gives each its own version.
export function versionPackages(
  root = fileURLToPath(new URL('../', import.meta.url)),
) {
  const directory = join(root, '.changeset');
  const pending = readdirSync(directory).filter(
    (file) => file.endsWith('.md') && file !== 'README.md',
  );
  const committed = execFileSync(
    'git',
    [
      'log',
      '--reverse',
      '--topo-order',
      '--diff-filter=A',
      '--name-only',
      '--format=',
      '--',
      '.changeset',
    ],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean)
    .map((file) => file.slice('.changeset/'.length));
  // Inside .changeset, so moving a file never crosses a drive.
  const waiting = mkdtempSync(join(directory, '.waiting-'));

  try {
    for (const file of pending) {
      renameSync(join(directory, file), join(waiting, file));
    }

    for (const file of orderChangesets(pending, committed)) {
      renameSync(join(waiting, file), join(directory, file));
      execFileSync(
        process.execPath,
        [
          fileURLToPath(import.meta.resolve('@changesets/cli/bin.js')),
          'version',
        ],
        { cwd: root, stdio: 'inherit' },
      );
    }
  } finally {
    // After a failure, the changesets not applied yet go back.
    for (const file of readdirSync(waiting)) {
      renameSync(join(waiting, file), join(directory, file));
    }

    rmSync(waiting, { recursive: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  versionPackages();
}
