import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

/** The folders that have the projects of the workspace. */
export const projectFolders = ['apps', 'packages', 'plugins', 'plugins/ui'];

export function readProjects(root = new URL('../', import.meta.url)) {
  return projectFolders
    .filter((group) => existsSync(new URL(`${group}/`, root)))
    .flatMap((group) =>
      readdirSync(new URL(`${group}/`, root), { withFileTypes: true })
        // Git leaves the folder of a removed project when it has files of its
        // own, such as node_modules.
        .filter((entry) =>
          existsSync(new URL(`${group}/${entry.name}/package.json`, root)),
        )
        .map((entry) => {
          const directory = `${group}/${entry.name}`;
          const manifest = JSON.parse(
            readFileSync(new URL(`${directory}/package.json`, root), 'utf8'),
          );
          const changelog = new URL(`${directory}/CHANGELOG.md`, root);

          return {
            directory,
            changelog: existsSync(changelog)
              ? readFileSync(changelog, 'utf8')
              : '',
            ...manifest,
          };
        }),
    );
}

// The versions above the newest known one in a changelog, oldest first. One
// release can hold several, because each changeset gets its own version.
export function versionsSince(changelog, isKnown) {
  const versions = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)\r?$/gm)].map(
    ([, version]) => version,
  );
  const known = versions.findIndex(isKnown);

  return versions.slice(0, known === -1 ? undefined : known).reverse();
}

export function planReleaseTags(projects, existingTags) {
  if (projects.some((project) => project.private !== true)) {
    throw new Error(
      'This release pipeline supports private projects only. Configure publishing explicitly before making a project public.',
    );
  }

  const existing = new Set(existingTags);

  return projects
    .filter((project) => project.version !== '0.0.0')
    .flatMap((project) =>
      versionsSince(project.changelog, (version) =>
        existing.has(`${project.name}@${version}`),
      ).map((version) => ({
        project,
        version,
        tag: `${project.name}@${version}`,
      })),
    );
}

// The notes of one version, from the changelog that Changesets generated.
export function readReleaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(`## ${version}`);

  if (start === -1) {
    return '';
  }

  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));

  return rest
    .slice(0, end === -1 ? undefined : end)
    .join('\n')
    .trim();
}

// The notes of every version released since `previous`, newest first, or of the
// current version when there is no newer one. Several versions are listed first,
// so cutting long notes short never hides one.
export function readNotesSince({ name, version, changelog }, previous) {
  const added = previous
    ? versionsSince(changelog, (item) => item === previous).reverse()
    : [];

  const notes = (added.length > 0 ? added : [version]).map((item) => {
    const text = readReleaseNotes(changelog, item);

    return `**${name}@${item}**\n${text || 'No release notes recorded.'}`;
  });

  if (added.length > 1) {
    notes.unshift(`${added.length} new versions: ${added.join(', ')}`);
  }

  return notes.join('\n\n');
}

// GitHub sometimes refuses a push because of an error on its own side, and
// accepts the same push moments later.
export async function retryPush(push, wait = setTimeout) {
  for (const seconds of [5, 15, 45, 90]) {
    try {
      return push();
    } catch {
      console.warn(`The push failed. Trying again in ${seconds} seconds.`);
      await wait(seconds * 1000);
    }
  }

  return push();
}

// Runs apart from tagging, so a release that failed is retried by the next run.
async function publishReleases(projects) {
  const published = execFileSync(
    'gh',
    [
      'api',
      '--paginate',
      'repos/{owner}/{repo}/releases',
      '--jq',
      '.[].tag_name',
    ],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n');

  // Oldest first, so a run that stops halfway is continued by the next one.
  for (const { project, version, tag } of planReleaseTags(
    projects,
    published,
  )) {
    execFileSync(
      'gh',
      [
        'release',
        'create',
        tag,
        '--verify-tag',
        '--title',
        tag,
        '--notes-file',
        '-',
        `--latest=${project.name === '@texivora/studio'}`,
      ],
      {
        input: readReleaseNotes(project.changelog, version),
        stdio: ['pipe', 'inherit', 'inherit'],
      },
    );
    // GitHub limits how fast releases can be created.
    await setTimeout(1000);
  }
}

async function main() {
  const projects = readProjects();
  const existing = execFileSync('git', ['ls-remote', '--tags', 'origin'], {
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((line) => line.split('refs/tags/')[1]?.replace(/\^\{\}$/, ''))
    .filter(Boolean);
  const localTags = execFileSync('git', ['tag', '--list'], { encoding: 'utf8' })
    .trim()
    .split('\n');
  const tags = planReleaseTags(projects, existing).map(({ tag }) => tag);

  for (const tag of tags) {
    if (!localTags.includes(tag)) {
      execFileSync('git', ['tag', tag], { stdio: 'inherit' });
    }
  }

  if (tags.length > 0) {
    // All or none, so a version is never skipped by a later run.
    await retryPush(() =>
      execFileSync(
        'git',
        [
          'push',
          '--atomic',
          'origin',
          ...tags.map((tag) => `refs/tags/${tag}`),
        ],
        { stdio: 'inherit' },
      ),
    );
  }

  await publishReleases(projects);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
