import { cloudflare } from '@cloudflare/vite-plugin';
import { reactLayoutDevtools } from '@jfdevelops/react-layout-devtools-vite';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';
import { localMigrations } from './local-migrations';
import manifest from './package.json' with { type: 'json' };

export default defineConfig({
  // Built into both the browser and server code, so a stale tab can tell.
  define: {
    'import.meta.env.VITE_STUDIO_VERSION': JSON.stringify(manifest.version),
  },
  // Vite 8.4 fails to pre-bundle the font URLs inside this package.
  optimizeDeps: { exclude: ['@tanstack/devtools'] },
  environments: {
    ssr: { optimizeDeps: { exclude: ['@tanstack/devtools'] } },
  },
  plugins: [
    localMigrations(),
    devtools(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    reactLayoutDevtools(),
    react(),
    tailwindcss(),
  ],
});
