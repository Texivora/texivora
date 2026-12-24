import './clear-git-environment.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readProjects } from './tag-releases.mjs';

export function checkCoverage(files, projects, changesets) {
  const added = new Set(
    files
      .filter(
        (file) =>
          /^\.changeset\/[^/]+\.md$/.test(file) &&
          file !== '.changeset/README.md',
      )
      .map((file) => file.slice('.changeset/'.length, -3)),
  );
  const entries = changesets.filter((changeset) => added.has(changeset.id));

  if (entries.length === 0) {
    return [
      'Add a changeset with pnpm changeset, or pnpm changeset --empty for a change that does not need a release.',
    ];
  }

  if (entries.every((entry) => entry.releases.length === 0)) {
    return [];
  }

  const released = new Set(
    entries.flatMap((entry) => entry.releases.map((release) => release.name)),
  );
  const changed = projects.filter((project) =>
    files.some(
      (file) =>
        file.startsWith(`${project.directory}/`) &&
        !/\.md$|\/tests?\/|\/vitest\.[^/]*config\.ts$/.test(file),
    ),
  );

  return changed
    .filter((project) => !released.has(project.name))
    .map((project) => `Add a release changeset for ${project.name}.`);
}

function main() {
  const base = `origin/${process.env.BASE_BRANCH ?? 'main'}`;
  const files = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=AMRD', `${base}...HEAD`],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n');
  const temporary = mkdtempSync(join(tmpdir(), 'texivora-changesets-'));

  try {
    const output = join(temporary, 'status.json');
    execFileSync(
      process.execPath,
      [
        fileURLToPath(import.meta.resolve('@changesets/cli/bin.js')),
        'status',
        '--since',
        base,
        '--output',
        output,
      ],
      { stdio: 'inherit' },
    );
    const plan = JSON.parse(readFileSync(output, 'utf8'));
    const errors = checkCoverage(files, readProjects(), plan.changesets);

    if (errors.length > 0) {
      throw new Error(errors.join('\n'));
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
