import { existsSync, readFileSync } from 'node:fs';
import { cloudflare } from '@cloudflare/vite-plugin';
import { reactLayoutDevtools } from '@jfdevelops/react-layout-devtools-vite';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';
import { localMigrations } from './local-migrations';
import manifest from './package.json' with { type: 'json' };
import { pluginFiles } from './plugin-files';

// portless serves Studio at a named HTTPS address and says which in
// PORTLESS_URL, so sign-in trusts that address, in each worktree too.
const portlessUrl = process.env.PORTLESS_URL;
const websiteUrl = localWebsiteUrl();

refuseFixedAuthUrl();

/**
 * Earlier `setup:local` runs wrote BETTER_AUTH_URL into .dev.vars, which
 * overrides the portless address and breaks sign-in, so start-up stops with
 * the fix instead.
 */
function refuseFixedAuthUrl() {
  const devVars = new URL('./.dev.vars', import.meta.url);

  if (
    portlessUrl &&
    existsSync(devVars) &&
    /^\s*BETTER_AUTH_URL\s*=/m.test(readFileSync(devVars, 'utf8'))
  ) {
    throw new Error(
      `apps/studio/.dev.vars sets BETTER_AUTH_URL, which overrides ${portlessUrl} and breaks sign-in. Delete that line, or run without portless: PORTLESS=0 pnpm dev.`,
    );
  }
}

/**
 * Where local links to Website go: its portless name with this worktree's
 * prefix, or its fixed port when portless is off.
 */
function localWebsiteUrl() {
  if (portlessUrl) {
    const url = new URL(portlessUrl);
    url.hostname = url.hostname.replace(/studio\.(texivora\.localhost)$/, '$1');

    return url.origin;
  }

  return process.env.PORTLESS === '0' ? 'http://localhost:3001' : undefined;
}

export default defineConfig({
  // portless picks the port; without it, Studio stays on 3000.
  server: { port: 3000, strictPort: true },
  // Built into both the browser and server code, so a stale tab can tell.
  define: {
    'import.meta.env.VITE_STUDIO_VERSION': JSON.stringify(manifest.version),
    ...(websiteUrl &&
      !process.env.VITE_WEBSITE_URL && {
        'import.meta.env.VITE_WEBSITE_URL': JSON.stringify(websiteUrl),
      }),
  },
  // Vite 8.4 fails to pre-bundle the font URLs inside this package.
  optimizeDeps: { exclude: ['@tanstack/devtools'] },
  environments: {
    ssr: {
      optimizeDeps: {
        exclude: [
          '@tanstack/devtools',
          // Plugins can be on different versions of it, and pre-bundling
          // would give all of them Studio's.
          '@texivora/plugin-sdk',
        ],
      },
    },
  },
  plugins: [
    localMigrations(),
    pluginFiles(),
    devtools(),
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      config: (worker) => {
        if (portlessUrl) {
          worker.vars = { ...worker.vars, BETTER_AUTH_URL: portlessUrl };
        }
      },
    }),
    tanstackStart(),
    reactLayoutDevtools(),
    react(),
    tailwindcss(),
  ],
});
