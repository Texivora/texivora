import { defineConfig } from 'vite-plus';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // scripts/affected.mjs decides which files run every test.
    forceRerunTriggers: [],
  },
});
