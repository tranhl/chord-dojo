import { defineConfig, devices } from '@playwright/test';

const PORT = 8766;

/**
 * End-to-end tests: the real app in Chromium, with a fake microphone that plays
 * synthesized strums (e2e/fake-mic.js). They run one at a time: the audio is real-time.
 */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Audio must run without a click first.
        launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
      },
    },
  ],
  webServer: {
    // Vite's dev server: the tests also load the app's own modules (and src/common/audio/testing/synth.js) by path.
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`, // even while a dev server of its own runs
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
