import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './support/env';

// Each run can write to its own folders (e.g. RUN_NAME=webkit) so separate runs don't overwrite each other.
const RUN = process.env.RUN_NAME ?? 'local';

export default defineConfig({
  testDir: './tests',
  outputDir: `test-results/${RUN}/artifacts`,
  globalSetup: './global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Tests share one backend and DB; each creates its own user, so they are independent,
  // but run serially to keep the shared backend's sequential IDs deterministic.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: `playwright-report/${RUN}` }],
    ['json', { outputFile: `test-results/${RUN}/results.json` }],
    ['junit', { outputFile: `test-results/${RUN}/junit.xml` }],
  ],
  use: {
    baseURL: BASE_URL,
    // For live demos: SLOWMO=500 npx playwright test ... --headed  (milliseconds between actions)
    launchOptions: { slowMo: Number(process.env.SLOWMO ?? 0) },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /user-session-replay/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /user-session-replay/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /user-session-replay/ },
    // User-session replay sends HTTP requests directly (no browser), so it runs once, not per browser.
    { name: 'api', testMatch: /user-session-replay/ },
  ],
});
