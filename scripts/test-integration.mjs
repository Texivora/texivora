import { spawnSync } from 'node:child_process';

const pnpmPath = process.env.npm_execpath;

if (!pnpmPath) {
  throw new Error('Run this script with pnpm test:integration.');
}

const result = spawnSync(
  process.execPath,
  [pnpmPath, '--filter', '@texivora/backend', 'test:integration'],
  { stdio: 'inherit' },
);
process.exit(result.status ?? 1);
