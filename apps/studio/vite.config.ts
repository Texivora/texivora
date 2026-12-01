import { cloudflare } from '@cloudflare/vite-plugin';
import { reactLayoutDevtools } from '@jfdevelops/react-layout-devtools-vite';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  plugins: [
    devtools(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    reactLayoutDevtools(),
    react(),
    tailwindcss(),
  ],
});
