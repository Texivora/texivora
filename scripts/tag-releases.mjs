import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function readProjects(root = new URL('../', import.meta.url)) {
  return ['apps', 'packages'].flatMap((group) =>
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

function main() {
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
  const tags = planReleaseTags(readProjects(), existing);

  for (const tag of tags) {
    if (!localTags.includes(tag)) {
      execFileSync('git', ['tag', tag], { stdio: 'inherit' });
    }

    execFileSync('git', ['push', 'origin', `refs/tags/${tag}`], {
      stdio: 'inherit',
    });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
