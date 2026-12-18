import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import { mockEnv, testSupplierEnv } from './tests/mocks/config';
import { vercelBypassStatePath } from './tests/utils/vercel-bypass';

dotenv.config({ path: '.env.local', quiet: true });

const isCI = !!process.env.CI;
const port = Number(process.env.PORT ?? 3000);
const externalBaseURL = process.env.BASE_URL;
const baseURL = externalBaseURL ?? `http://localhost:${port}`;
const vercelBypass = !!externalBaseURL && !!process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: './tests',
  globalSetup: './tests/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['github']]
    : [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL,
    storageState: vercelBypass ? vercelBypassStatePath : undefined,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'unit',
      testDir: './tests/unit',
    },
    {
      name: 'api',
      testDir: './tests/api',
    },
    {
      name: 'bot',
      testDir: './tests/bot',
    },
    {
      name: 'db',
      testDir: './tests/db',
    },
    {
      name: 'e2e-chromium',
      testDir: './tests/e2e',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'e2e-mobile',
      testDir: './tests/e2e',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'e2e-mobile-safari',
      testDir: './tests/e2e',
      use: { ...devices['iPhone 14'] },
    },
  ],

  webServer: externalBaseURL
    ? undefined
    : {
        command: isCI ? `npm run build && npm run start -- -p ${port}` : `npm run dev -- -p ${port}`,
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 180_000,
        env: { ...testSupplierEnv, ...mockEnv },
      },
});
