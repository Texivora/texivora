import { spawnSync } from 'node:child_process';

const pnpmPath = process.env.npm_execpath;

if (!pnpmPath) {
  throw new Error('Run this script with pnpm test:integration.');
}

const result = spawnSync(
  process.execPath,
  [pnpmPath, '--filter', '@texivora/studio', 'test:integration'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      TEST_DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://platform_app:local-runtime-only@127.0.0.1:55432/platform_test',
      TEST_MIGRATION_DATABASE_URL:
        process.env.TEST_MIGRATION_DATABASE_URL ??
        'postgresql://platform:local-development-only@127.0.0.1:55432/platform_test',
    },
  },
);
process.exit(result.status ?? 1);
