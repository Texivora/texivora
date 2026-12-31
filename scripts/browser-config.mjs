import path from 'node:path';

/**
 * How many Playwright workers run at once. Each gets its own servers and
 * database, so its tests run one at a time against them as a single worker's
 * did. More than about two gain little, because the servers share the CPU.
 */
export function browserWorkers() {
  const workers = Number(process.env.BROWSER_WORKERS ?? 2);

  if (!Number.isInteger(workers) || workers < 1 || workers > 8) {
    throw new Error('BROWSER_WORKERS must be a whole number from 1 to 8.');
  }

  return workers;
}

/**
 * The first server's port. pnpm test:e2e, also in CI, and the push hook pick
 * a free one and set BROWSER_PORT.
 */
function browserPort() {
  const port = Number(process.env.BROWSER_PORT ?? 3100);

  if (!Number.isInteger(port) || port < 1024 || port > 65000) {
    throw new Error('BROWSER_PORT must be a port from 1024 to 65000.');
  }

  return port;
}

/**
 * The servers for one worker, ten ports apart. Published test sites are
 * served from <slug>.localhost on the sites port. The apps are built with the
 * first worker's addresses, so links between Studio and the website point there.
 */
export function browserOrigins(index = 0, firstPort = browserPort()) {
  const port = firstPort + index * 10;

  return {
    studio: `http://localhost:${port}`,
    website: `http://localhost:${port + 1}`,
    sites: `http://localhost:${port + 2}`,
  };
}

// The current Playwright worker's servers; the first worker's outside one.
const current = browserOrigins(Number(process.env.TEST_PARALLEL_INDEX ?? 0));
export const studioOrigin = current.studio;
export const websiteOrigin = current.website;
export const sitesOrigin = current.sites;

// Studio and the sites Worker share these, as they do in production.
const database = {
  binding: 'DB',
  database_name: 'browser-tests',
  database_id: '00000000-0000-0000-0000-000000000000',
  remote: false,
};
const sitesBucket = {
  binding: 'SITES',
  bucket_name: 'browser-tests-sites',
  remote: false,
};

const filesBucket = {
  bucket_name: 'browser-tests',
  remote: false,
};

export function browserWorkerConfig(
  app,
  built,
  root,
  origins = browserOrigins(),
) {
  if (!['studio', 'website'].includes(app)) {
    throw new Error('Unknown browser-test app.');
  }

  const directory = path.join(root, 'apps', app, 'dist', 'server');

  return {
    name: `texivora-browser-${app}`,
    main: path.resolve(directory, built.main),
    compatibility_date: built.compatibility_date,
    compatibility_flags: built.compatibility_flags,
    rules: built.rules,
    no_bundle: true,
    assets: {
      // Studio reads its plugin files through this binding.
      ...(built.assets.binding ? { binding: built.assets.binding } : {}),
      directory: path.resolve(directory, built.assets.directory),
    },
    observability: { enabled: false },
    ...(app === 'studio'
      ? {
          vars: {
            BETTER_AUTH_URL: origins.studio,
            // Wrangler keeps sent email in its Local Explorer for the tests.
            EMAIL_DELIVERY: 'cloudflare',
            EMAIL_FROM: 'studio@example.test',
            LOG_LEVEL: 'warn',
            // Only offers domains; nothing in these tests reaches Cloudflare.
            CUSTOM_HOSTNAMES_ZONE_ID: '0'.repeat(32),
            CUSTOM_HOSTNAMES_API_TOKEN: 'browser-tests',
            CUSTOM_HOSTNAMES_TARGET: 'domains.example.test',
            SITES_URL: `http://{slug}.localhost:${new URL(origins.sites).port}`,
          },
          send_email: [{ name: 'EMAIL' }],
          workflows: [
            {
              binding: 'SAMPLE_JOBS',
              name: 'browser-samples',
              class_name: 'SampleGenerationWorkflow',
            },
            {
              binding: 'ICON_PACKS',
              name: 'browser-icon-packs',
              class_name: 'IconPackWorkflow',
            },
          ],
          d1_databases: [
            {
              ...database,
              migrations_dir: path.join(
                root,
                'packages',
                'database',
                'd1-migrations',
              ),
            },
          ],
          r2_buckets: [
            { binding: 'WORKSPACE_IMAGES', ...filesBucket },
            sitesBucket,
          ],
        }
      : {}),
  };
}

/** The sites Worker runs from source, against Studio's test data. */
export function sitesWorkerConfig(root) {
  return {
    name: 'texivora-browser-sites',
    main: path.join(root, 'apps', 'sites', 'src', 'index.ts'),
    compatibility_date: '2026-11-30',
    observability: { enabled: false },
    vars: { SITES_DOMAIN: 'localhost' },
    d1_databases: [database],
    r2_buckets: [sitesBucket, { binding: 'FILES', ...filesBucket }],
  };
}
