import { defineConfig, devices } from '@playwright/test';

import { assertIsolatedE2EEnv } from './src/lib/e2eIsolation';

// Fail before Playwright starts a server, not only in global setup.
assertIsolatedE2EEnv(process.env);

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    storageState: 'e2e/.auth/user.json',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: false,
    // Never inherit live music-provider credentials from .env.local.
    env: { SPOTIFY_CLIENT_ID: 'fixture', SPOTIFY_CLIENT_SECRET: 'fixture', SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:3000/api/auth/spotify/callback', TICKETMASTER_API_KEY: '', HMO_PROVIDER_CLEARANCE: 'false' },
    timeout: 120_000,
  },
});
