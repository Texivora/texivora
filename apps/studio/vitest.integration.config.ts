import { defineConfig } from 'vite-plus';

export default defineConfig({
  test: { include: ['test/**/*.integration.ts'], testTimeout: 15000 },
});
