import { execSync } from 'node:child_process';

const [app, environment = 'production'] = process.argv.slice(2);
const isKnown =
  (app === 'studio' && ['production', 'alpha'].includes(environment)) ||
  (app === 'website' && environment === 'production');

if (!isKnown) {
  throw new Error('Usage: deploy.mjs <studio|website> [production|alpha]');
}

const options = {
  cwd: new URL(`../apps/${app}/`, import.meta.url),
  stdio: 'inherit',
};

if (app === 'studio') {
  execSync('pnpm build', {
    ...options,
    env: { ...process.env, CLOUDFLARE_ENV: environment },
  });
  execSync(
    `pnpm exec wrangler d1 migrations apply DB --env ${environment} --remote`,
    { ...options, env: { ...process.env, CI: '1' } },
  );
} else {
  execSync('pnpm build', options);
}

execSync('pnpm exec wrangler deploy', options);
