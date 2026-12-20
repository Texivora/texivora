import { execSync } from 'node:child_process';

const [app, environment = 'production'] = process.argv.slice(2);
const isKnown =
  (app === 'studio' && ['production', 'alpha'].includes(environment)) ||
  (['sites', 'website'].includes(app) && environment === 'production');

if (!isKnown) {
  throw new Error(
    'Usage: deploy.mjs <studio|sites|website> [production|alpha]',
  );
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
} else if (app === 'sites') {
  // The Worker reads the release tables, so it never runs ahead of them,
  // even if Studio's deploy failed before it applied the migrations.
  execSync(
    'pnpm exec wrangler d1 migrations apply DB --env production --remote',
    {
      ...options,
      env: { ...process.env, CI: '1' },
    },
  );
} else {
  execSync('pnpm build', options);
}

// Studio and the website build their environment in; the sites Worker names it.
execSync(
  app === 'sites'
    ? 'pnpm exec wrangler deploy --env production'
    : 'pnpm exec wrangler deploy',
  options,
);
