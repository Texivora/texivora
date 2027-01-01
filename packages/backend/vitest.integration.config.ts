import { defineConfig } from 'vite-plus';

export default defineConfig({
  // Long enough for a busy computer; it is only there to end a test that hangs.
  test: {
    include: ['test/**/*.integration.ts'],
    testTimeout: 30000,
    // scripts/affected.mjs decides which files run every test.
    forceRerunTriggers: [],
  },
});
