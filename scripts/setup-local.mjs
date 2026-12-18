import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const pnpmPath = process.env.npm_execpath;

if (!pnpmPath) {
  throw new Error('Run this script with pnpm setup:local.');
}

const configPath = 'apps/studio/.dev.vars';

if (!existsSync(configPath)) {
  writeFileSync(
    configPath,
    `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"\n`,
  );
} else if (/^\s*BETTER_AUTH_URL\s*=/m.test(readFileSync(configPath, 'utf8'))) {
  // portless gives Studio its address; a fixed one here would override it,
  // so `pnpm dev` refuses to start until the line is gone.
  console.warn(
    `${configPath} sets BETTER_AUTH_URL. Delete that line: pnpm dev stops while it is there, because it would break sign-in at https://studio.texivora.localhost.`,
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
