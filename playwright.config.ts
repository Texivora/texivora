import { defineConfig } from '@playwright/test';
import {
  sitesOrigin,
  studioOrigin,
  websiteOrigin,
} from './scripts/browser-config.mjs';

if (!process.env.BROWSER_TEST_RUN_DIR) {
  throw new Error(
    'Use pnpm test:e2e so browser tests get isolated Workers and fresh local data.',
  );
}

export default defineConfig({
  testDir: './tests/e2e',
  // Built local Workers are owned by this run; never reuse development servers.
  // Auth-limit scenarios share one local client bucket; keep their ordering deterministic.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  use: {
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
  webServer: [
    {
      command: 'node scripts/browser-server.mjs studio',
      url: `${studioOrigin}/login`,
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'node scripts/browser-server.mjs website',
      url: websiteOrigin,
      reuseExistingServer: false,
      timeout: 120000,
    },
    {
      command: 'node scripts/browser-server.mjs sites',
      // The bare origin has no site, so wait for the port instead of a 200.
      port: Number(new URL(sitesOrigin).port),
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
