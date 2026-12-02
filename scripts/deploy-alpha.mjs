import { execSync } from 'node:child_process';

const options = {
  cwd: new URL('../apps/studio/', import.meta.url),
  env: { ...process.env, CLOUDFLARE_ENV: 'alpha' },
  stdio: 'inherit',
};

execSync('pnpm build', options);
execSync('pnpm exec wrangler deploy', {
  ...options,
  env: process.env,
});
