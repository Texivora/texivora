import path from 'node:path';

export const studioOrigin = 'http://localhost:3100';
export const websiteOrigin = 'http://localhost:3101';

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
            EMAIL_DELIVERY: 'mailpit',
            MAILPIT_URL: 'http://127.0.0.1:8025',
            LOG_LEVEL: 'warn',
          },
          d1_databases: [
            {
              binding: 'DB',
              database_name: 'browser-tests',
              database_id: '00000000-0000-0000-0000-000000000000',
              migrations_dir: path.join(
                root,
                'packages',
                'database',
                'd1-migrations',
              ),
              remote: false,
            },
          ],
          r2_buckets: [
            {
              binding: 'WORKSPACE_IMAGES',
              bucket_name: 'browser-tests',
              remote: false,
            },
          ],
        }
      : {}),
  };
}
