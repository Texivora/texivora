import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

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
      '-c',
      'CREATE DATABASE platform_test',
    ],
    { stdio: 'inherit' },
  );
}

const databaseUrl =
  'postgresql://platform:local-development-only@127.0.0.1:55432/platform';
const runtimeUrl =
  'postgresql://platform_app:local-runtime-only@127.0.0.1:55432/platform';
const configPath = 'apps/studio/.dev.vars';

execFileSync(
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
    'platform',
    '-v',
    'ON_ERROR_STOP=1',
  ],
  {
    input: readFileSync('packages/database/permissions/local-role.sql', 'utf8'),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
);

if (!existsSync(configPath)) {
  writeFileSync(
    configPath,
    [
      `DATABASE_URL="${runtimeUrl}"`,
      `BETTER_AUTH_SECRET="${randomBytes(32).toString('hex')}"`,
      'BETTER_AUTH_URL="http://localhost:3000"',
      'EMAIL_DELIVERY="mailpit"',
      'MAILPIT_URL="http://127.0.0.1:8025"',
      '',
    ].join('\n'),
  );
} else {
  const content = readFileSync(configPath, 'utf8');
  const oldLocalUrl =
    /^DATABASE_URL=["']?postgresql:\/\/platform:local-development-only@127\.0\.0\.1:55432\/platform["']?\r?$/m;

  if (oldLocalUrl.test(content)) {
    writeFileSync(
      configPath,
      content.replace(oldLocalUrl, `DATABASE_URL="${runtimeUrl}"`),
    );
    console.log(
      'Updated the previous local superuser connection to the restricted runtime role. Other settings were preserved.',
    );
  }
}

execFileSync(
  process.execPath,
  [pnpmPath, '--filter', '@texivora/database', 'db:migrate'],
  {
    stdio: 'inherit',
    env: { ...process.env, MIGRATION_DATABASE_URL: databaseUrl },
  },
);
console.log(
  'Local services are ready. Run pnpm dev. Email is captured at http://localhost:8025.',
);
