import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // Lets CI share single tests, not only whole files, between machines.
  fullyParallel: true,
  workers: 1,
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
