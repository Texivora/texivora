import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const pnpmPath = process.env.npm_execpath;

if (!pnpmPath) {
  throw new Error('Run this script with pnpm setup:local.');
}

const configPath = 'apps/studio/.dev.vars';

if (!existsSync(configPath)) {
  writeFileSync(
    configPath,
    [
      `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"`,
      'BETTER_AUTH_URL="http://localhost:3000"',
      '',
    ].join('\n'),
  );
}

execFileSync(
  process.execPath,
  [
    pnpmPath,
    '--filter',
    '@texivora/studio',
    'exec',
    'wrangler',
    'd1',
    'migrations',
    'apply',
    'DB',
    '--local',
  ],
  { stdio: 'inherit' },
);
console.log('Local D1 is ready. Existing environment settings were preserved.');
