import { defineConfig, devices } from '@playwright/test';

const PORT = '5173';
const baseURL = `http://localhost:${PORT}`;

// Optional: point at a preinstalled Chromium when the bundled one is missing
// (for example in sandboxes). Otherwise run `npx playwright install chromium`.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Software WebGL shades physically based materials slowly, so a test that loads the office twice needs headroom.
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // One browser per CI runner: software WebGL takes every CPU, and two browsers starve each other.
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    // Behaviour tests run at Low graphics: software WebGL then draws a frame in
    // about two thirds of the time, so clicks and panels answer sooner.
    // quality.spec.ts clears this to test the real defaults.
    storageState: {
      cookies: [],
      origins: [{ origin: baseURL, localStorage: [{ name: 'forgeville.quality', value: 'low' }] }],
    },
    // Recording traces costs CI a third of its CPU, which is what the slow 3D tests lack.
    trace: process.env.CI ? 'off' : 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          // Software WebGL, so the 3D smoke test does not depend on a GPU.
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
          ...(executablePath ? { executablePath } : {}),
        },
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
