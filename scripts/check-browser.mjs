import { chromium } from '@playwright/test';

try {
  const browser = await chromium.launch();
  await browser.close();
} catch {
  console.error(
    'Chromium is required for commit validation. Run pnpm exec playwright install chromium (on Linux, add --with-deps), then retry.',
  );
  process.exitCode = 1;
}
