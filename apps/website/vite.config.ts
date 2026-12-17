import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

const studioUrl = localStudioUrl();

/**
 * Where local links to Studio go: its portless name with this worktree's
 * prefix, or its fixed port when portless is off.
 */
function localStudioUrl() {
  const portlessUrl = process.env.PORTLESS_URL;

  if (portlessUrl) {
    const url = new URL(portlessUrl);
    url.hostname = url.hostname.replace(
      /(^|\.)(texivora\.localhost)$/,
      '$1studio.$2',
    );

    return url.origin;
  }

  return process.env.PORTLESS === '0' ? 'http://localhost:3000' : undefined;
}

export default defineConfig({
  // portless picks the port; without it, Website stays on 3001.
  server: { port: 3001, strictPort: true },
  ...(studioUrl &&
    !process.env.VITE_STUDIO_URL && {
      define: { 'import.meta.env.VITE_STUDIO_URL': JSON.stringify(studioUrl) },
    }),
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    react(),
    tailwindcss(),
  ],
});
