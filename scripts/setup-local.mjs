import { execFileSync } from 'node:child_process';

import { randomBytes } from 'node:crypto';

import { existsSync, writeFileSync } from 'node:fs';

const pnpmPath = process.env.npm_execpath;

if (!pnpmPath) {
  throw new Error('Run this script with pnpm setup:local.');
}

execFileSync('docker', ['compose', 'up', '-d', '--wait'], { stdio: 'inherit' });
const testDatabaseExists = execFileSync(
  'docker',
  [
    'compose',
    'exec',
    '-T',
    'postgres',
    'psql',
    '-U',
    'platform',
    '-d',
    'postgres',
    '-tAc',
    "SELECT 1 FROM pg_database WHERE datname = 'platform_test'",
  ],
  { encoding: 'utf8' },
).trim();

if (testDatabaseExists !== '1') {
  execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'platform', '-d', 'postgres', '-c', 'CREATE DATABASE platform_test'],
    { stdio: 'inherit' },
  );
}

const databaseUrl = 'postgresql://platform:local-development-only@127.0.0.1:55432/platform';
const configPath = 'apps/studio/.dev.vars';

if (!existsSync(configPath)) {
  writeFileSync(
    configPath,
    [
      `DATABASE_URL="${databaseUrl}"`,
      `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"`,
      'BETTER_AUTH_URL="http://localhost:3000"',
      'EMAIL_DELIVERY="mailpit"',
      'MAILPIT_URL="http://127.0.0.1:8025"',
      '',
    ].join('\n'),
  );
}

execFileSync(process.execPath, [pnpmPath, '--filter', '@management-platform/database', 'db:migrate'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: databaseUrl },
});
console.log('Local services are ready. Run pnpm dev. Email is captured at http://localhost:8025.');
