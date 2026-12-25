import { defineConfig } from '@playwright/test';
import {
  browserOrigins,
  browserWorkers,
  studioOrigin,
} from './scripts/browser-config.mjs';

if (!process.env.BROWSER_TEST_RUN_DIR) {
  throw new Error(
    'Use pnpm test:e2e so browser tests get isolated Workers and fresh local data.',
  );
}

export default defineConfig({
  testDir: './tests/e2e',
  tsconfig: './tests/tsconfig.json',
  // Built local Workers are owned by this run; never reuse development servers.
  // Each worker has its own servers, so a worker's tests run one at a time
  // against them, as they did with a single worker. Set BROWSER_WORKERS, not
  // --workers, so the servers match.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: browserWorkers(),
  use: {
    // Workers load this file too, and studioOrigin is the current worker's.
    baseURL: studioOrigin,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  projects: [
    { name: 'studio', testIgnore: /website\.spec\.ts/ },
    { name: 'website', testMatch: /website\.spec\.ts/ },
  ],
  webServer: Array.from({ length: browserWorkers() }, (_, index) => {
    const origins = browserOrigins(index);

    return [
      {
        command: `node scripts/browser-server.mjs studio ${index}`,
        url: `${origins.studio}/login`,
        reuseExistingServer: false,
        timeout: 120000,
      },
      {
        command: `node scripts/browser-server.mjs website ${index}`,
        url: origins.website,
        reuseExistingServer: false,
        timeout: 120000,
      },
      {
        command: `node scripts/browser-server.mjs sites ${index}`,
        // The bare origin has no site, so wait for the port instead of a 200.
        port: Number(new URL(origins.sites).port),
        reuseExistingServer: false,
        timeout: 120000,
      },
    ];
  }).flat(),
});
