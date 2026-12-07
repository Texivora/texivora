import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function readProjects(root = new URL('../', import.meta.url)) {
  return ['apps', 'packages', 'plugins']
    .filter((group) => existsSync(new URL(`${group}/`, root)))
    .flatMap((group) =>
      readdirSync(new URL(`${group}/`, root), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => {
          const directory = `${group}/${entry.name}`;
          const manifest = JSON.parse(
            readFileSync(new URL(`${directory}/package.json`, root), 'utf8'),
          );

          return { directory, ...manifest };
        }),
    );
}

export function planReleaseTags(projects, existingTags) {
  if (projects.some((project) => project.private !== true)) {
    throw new Error(
      'This release pipeline supports private projects only. Configure publishing explicitly before making a project public.',
    );
  }

  return projects
    .filter((project) => project.version !== '0.0.0')
    .map((project) => `${project.name}@${project.version}`)
    .filter((tag) => !existingTags.includes(tag));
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

// Runs apart from tagging, so a release that failed is retried by the next run.
function publishReleases(projects) {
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

  for (const tag of planReleaseTags(projects, published)) {
    const project = projects.find(({ name, version }) => {
      return tag === `${name}@${version}`;
    });
    const changelog = new URL(
      `../${project.directory}/CHANGELOG.md`,
      import.meta.url,
    );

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
        input: readReleaseNotes(
          readFileSync(changelog, 'utf8'),
          project.version,
        ),
        stdio: ['pipe', 'inherit', 'inherit'],
      },
    );
  }
}

function main() {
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
  const tags = planReleaseTags(projects, existing);

  for (const tag of tags) {
    if (!localTags.includes(tag)) {
      execFileSync('git', ['tag', tag], { stdio: 'inherit' });
    }

    execFileSync('git', ['push', 'origin', `refs/tags/${tag}`], {
      stdio: 'inherit',
    });
  }

  publishReleases(projects);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
