import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readProjects } from './tag-releases.mjs';

export function formatChangelogs(root = new URL('../', import.meta.url)) {
  const files = readProjects(root)
    .map((project) => new URL(`${project.directory}/CHANGELOG.md`, root))
    .filter((file) => existsSync(file))
    .map((file) => fileURLToPath(file));

  if (files.length) {
    execFileSync(
      process.execPath,
      [
        fileURLToPath(import.meta.resolve('@biomejs/biome/bin/biome')),
        'format',
        '--write',
        '--config-path',
        fileURLToPath(new URL('biome.json', root)),
        ...files,
      ],
      { cwd: fileURLToPath(root), stdio: 'pipe' },
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  formatChangelogs();
}
