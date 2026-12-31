import { execSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const {
  positionals: [app, environment = 'production'],
  // Does everything but touch Cloudflare, to try out a changed config.
  values: { 'dry-run': dryRun },
} = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean', default: false } },
});
const isKnown =
  (app === 'studio' && ['production', 'alpha'].includes(environment)) ||
  (['latex', 'sites', 'website'].includes(app) && environment === 'production');

if (!isKnown) {
  throw new Error(
    'Usage: deploy.mjs <studio|latex|sites|website> [production|alpha] [--dry-run]',
  );
}

const options = {
  cwd: new URL(`../apps/${app}/`, import.meta.url),
  stdio: 'inherit',
};

function applyMigrations() {
  if (dryRun) {
    return;
  }

  execSync(
    `pnpm exec wrangler d1 migrations apply DB --env ${environment} --remote`,
    { ...options, env: { ...process.env, CI: '1' } },
  );
}

if (app === 'studio') {
  execSync('pnpm build', {
    ...options,
    env: { ...process.env, CLOUDFLARE_ENV: environment },
  });
  applyMigrations();
} else if (app === 'sites') {
  // The Worker reads the release tables, so it never runs ahead of them,
  // even if Studio's deploy failed before it applied the migrations.
  applyMigrations();
} else if (app === 'website') {
  execSync('pnpm build', options);
}

// The LaTeX Worker has no build of its own: Wrangler makes its image, which
// needs Docker. Studio and the website build their environment in; the sites
// Worker names it.
execSync(
  [
    'pnpm exec wrangler deploy',
    ...(app === 'sites' ? ['--env production'] : []),
    ...(dryRun ? ['--dry-run'] : []),
  ].join(' '),
  options,
);
