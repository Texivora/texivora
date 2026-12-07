import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // Share one server pair across the affected projects and two CI workers.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 1,
  use: {
    baseURL: 'http://localhost:3000',
    headless: true,
    trace: 'retain-on-failure',
  },
  reporter: 'list',
  projects: [
    { name: 'studio', testIgnore: /website\.spec\.ts/ },
    { name: 'website', testMatch: /website\.spec\.ts/ },
  ],
  webServer: [
    {
      command: 'pnpm --filter @texivora/studio dev',
      url: 'http://localhost:3000/login',
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    {
      command: 'pnpm --filter @texivora/website dev',
      url: 'http://localhost:3001',
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
  ],
});
