import { defineConfig, devices } from '@playwright/test';

// E2E scaffold. Browsers are NOT installed by setup; run `npx playwright install chromium` when needed.
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:5173', locale: 'ar-SA' },
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
});
