import { defineConfig } from 'vite-plus';

import { cloudflare } from '@cloudflare/vite-plugin';

import { tanstackStart } from '@tanstack/react-start/plugin/vite';

import react from '@vitejs/plugin-react';

import tailwindcss from '@tailwindcss/vite';

import { devtools } from '@tanstack/devtools-vite';

import { reactLayoutDevtools } from '@jfdevelops/react-layout-devtools-vite';

export default defineConfig({
  plugins: [devtools(), cloudflare({ viteEnvironment: { name: 'ssr' } }), tanstackStart(), reactLayoutDevtools(), react(), tailwindcss()],
});
