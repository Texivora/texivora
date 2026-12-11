import path from 'node:path';

export const studioOrigin = 'http://localhost:3100';
export const websiteOrigin = 'http://localhost:3101';
// Published test sites are served from <slug>.localhost on this port.
export const sitesOrigin = 'http://localhost:3102';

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

export function browserWorkerConfig(app, built, root) {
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
    assets: { directory: path.resolve(directory, built.assets.directory) },
    observability: { enabled: false },
    ...(app === 'studio'
      ? {
          vars: {
            BETTER_AUTH_URL: studioOrigin,
            // Wrangler keeps sent email in its Local Explorer for the tests.
            EMAIL_DELIVERY: 'cloudflare',
            EMAIL_FROM: 'studio@example.test',
            LOG_LEVEL: 'warn',
            SITES_URL: `http://{slug}.localhost:${new URL(sitesOrigin).port}`,
          },
          send_email: [{ name: 'EMAIL' }],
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
            {
              binding: 'WORKSPACE_IMAGES',
              bucket_name: 'browser-tests',
              remote: false,
            },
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
    r2_buckets: [sitesBucket],
  };
}
