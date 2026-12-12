// @ts-check
import { defineConfig, devices } from '@playwright/test';

/**
 * E2E configuration.
 *
 * The app is a Vite build served as static files from ./dist by
 * @lopatnov/express-reverse-proxy (`lerp`). Serving the raw `src` folder does not
 * work, because the browser cannot resolve bare imports such as `three`.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: 'http://127.0.0.1:8000',
    locale: 'ru-RU',
    // A smaller viewport keeps the software WebGL renderer (swiftshader) fast
    // enough for a whole bot game to finish inside the test timeout.
    viewport: { width: 880, height: 600 },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    command: 'npm run build && npx lerp --config server-config.json',
    url: 'http://127.0.0.1:8000',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
