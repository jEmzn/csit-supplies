import { defineConfig, devices } from '@playwright/test';

/**
 * System (end-to-end) tests: drive the real Next.js front-end (port 5173)
 * against the real NestJS back-end (port 3000, SQLite seeded by `npm run db:reset`).
 *
 *   npm test               -> headless
 *   npm run test:headed    -> visible browser, slowed down so a human can follow
 */
const slowMo = Number(process.env.SLOWMO ?? 0);

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1, // the flows share one database and build on each other
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: process.env.WEB_URL ?? 'http://localhost:5173',
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'on',
    video: 'on',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 800 },
    launchOptions: { slowMo },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      command: 'npm run start:dev',
      cwd: '../server',
      url: 'http://localhost:3000/static/materials/ST-001.jpg',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      cwd: '../web',
      url: 'http://localhost:5173/login',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
