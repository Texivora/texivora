import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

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

// GitHub lets a repository create 80 things a minute and 500 an hour.
const betweenReleases = 800;
const maximumReleases = 480;

/**
 * Creates the releases of all projects beside each other, and those of one
 * project oldest first. One that fails ends only its project's, so the next run
 * finds the newest release of each project and goes on from there.
 */
export async function createReleases(releases, create, wait = setTimeout) {
  const errors = [];
  let turn = Promise.resolve();

  // One queue for all of them, so together they stay within GitHub's limit.
  function nextTurn() {
    const mine = turn;
    turn = mine.then(() => wait(betweenReleases));

    return mine;
  }

  await Promise.all(
    Object.values(Object.groupBy(releases, ({ project }) => project.name)).map(
      async (own) => {
        try {
          for (const release of own) {
            await nextTurn();
            await create(release);
          }
        } catch (error) {
          errors.push(error);
        }
      },
    ),
  );

  if (errors.length > 0) {
    throw new AggregateError(errors, 'Some releases could not be created.');
  }
}

async function createRelease({ project, version, tag }) {
  const creating = promisify(execFile)('gh', [
    'release',
    'create',
    tag,
    '--verify-tag',
    '--title',
    tag,
    '--notes-file',
    '-',
    `--latest=${project.name === '@texivora/studio'}`,
  ]);
  creating.child.stdin.end(readReleaseNotes(project.changelog, version));
  const { stdout } = await creating;
  console.log(stdout.trim());
}

function readTags() {
  return execFileSync('git', ['ls-remote', '--tags', 'origin'], {
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((line) => line.split('refs/tags/')[1]?.replace(/\^\{\}$/, ''))
    .filter(Boolean);
}

/** How many releases still fit in the hour, given when others were created. */
export function remainingReleases(createdAt, now = Date.now()) {
  const recent = createdAt.filter(
    (time) => now - Date.parse(time) < 60 * 60 * 1000,
  );

  return Math.max(0, maximumReleases - recent.length);
}

// A workflow of its own does this, as nothing has to wait for it.
async function publishReleases() {
  const existing = execFileSync(
    'gh',
    [
      'api',
      '--paginate',
      'repos/{owner}/{repo}/releases',
      '--jq',
      '.[] | [.tag_name, .published_at] | @tsv',
    ],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .map((line) => line.split('\t'));
  const tags = new Set(readTags());
  // A version that has no tag yet is released by the run after its own.
  const releases = planReleaseTags(
    readProjects(),
    existing.map(([tag]) => tag),
  ).filter(({ tag }) => tags.has(tag));
  const allowed = remainingReleases(existing.map(([, time]) => time));

  if (releases.length > allowed) {
    console.warn(
      `GitHub allows ${allowed} of these ${releases.length} releases right now. Run this workflow again in an hour, or the next release creates the others.`,
    );
  }

  await createReleases(releases.slice(0, allowed), createRelease);
}

async function pushTags() {
  const localTags = execFileSync('git', ['tag', '--list'], { encoding: 'utf8' })
    .trim()
    .split('\n');
  const tags = planReleaseTags(readProjects(), readTags()).map(
    ({ tag }) => tag,
  );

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

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `count=${tags.length}\n`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await (process.argv[2] === 'publish' ? publishReleases() : pushTags());
}
