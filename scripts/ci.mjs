import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readProjects } from './tag-releases.mjs';

export function checkCommands(names, projects) {
  if (
    !Array.isArray(names) ||
    names.some((name) => !projects.some((project) => project.name === name))
  ) {
    throw new Error('PACKAGES must contain known workspace package names.');
  }

  const commands = [];

  for (const script of ['typecheck', 'test', 'test:integration', 'build']) {
    const selected = projects.filter(
      (project) =>
        names.includes(project.name) &&
        project.scripts?.[script] &&
        (script !== 'build' ||
          project.scripts.build !== project.scripts.typecheck),
    );

    if (selected.length) {
      commands.push([
        ...selected.flatMap((project) => ['--filter', project.name]),
        '-r',
        'run',
        '--if-present',
        script,
      ]);
    }
  }

  return commands;
}

export function browserCommand(apps) {
  if (
    !Array.isArray(apps) ||
    !apps.length ||
    apps.some((app) => !['studio', 'website'].includes(app))
  ) {
    throw new Error('APPS must contain studio and/or website.');
  }

  // Polish tests cover interface details and run locally with pnpm test:e2e.
  return [
    'test:e2e',
    '--grep-invert',
    '@polish',
    ...[...new Set(apps)].flatMap((app) => ['--project', app]),
  ];
}

export function runCommands(commands, run) {
  for (const command of commands) {
    const status = run(command);

    if (status !== 0) {
      return status ?? 1;
    }
  }

  return 0;
}

function main() {
  const pnpm = process.env.npm_execpath;

  if (!pnpm) {
    throw new Error('Run pnpm ci:check or pnpm ci:browser.');
  }

  const mode = process.argv[2];
  const commands =
    mode === 'check'
      ? checkCommands(JSON.parse(process.env.PACKAGES ?? '[]'), readProjects())
      : mode === 'browser'
        ? [browserCommand(JSON.parse(process.env.APPS ?? '[]'))]
        : null;

  if (!commands) {
    throw new Error('Usage: ci.mjs <check|browser>');
  }

  process.exitCode = runCommands(
    commands,
    (command) =>
      spawnSync(process.execPath, [pnpm, ...command], { stdio: 'inherit' })
        .status,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
