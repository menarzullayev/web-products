import { defineConfig, devices } from '@playwright/test';

/** Needs both builds first: `pnpm build && pnpm build:full`. With BASE_URL only the live site is tested. */
const live = process.env.BASE_URL;
const port = Number(process.env.PORT ?? 4321);
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: Number(process.env.WORKERS ?? (process.env.CI ? 2 : 10)),
  forbidOnly: true,
  reporter: [['line']],
  snapshotPathTemplate: '{testDir}/pictures/{arg}{ext}',
  use: { baseURL: live ?? `http://127.0.0.1:${port}`, serviceWorkers: 'block', trace: 'retain-on-failure' },
  webServer: live
    ? undefined
    : ['dist', 'dist-full'].map((dir, i) => ({ command: `node tests/serve.ts ${port + i} ${dir}`, url: `http://127.0.0.1:${port + i}/`, reuseExistingServer: false })),
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] }, testIgnore: /performance|themes/ },
    // Long tests of their own, so that CI can share them out evenly
    { name: 'themes', use: { ...devices['Pixel 7'] }, testMatch: /themes/ },
    // Theme rules do not depend on the browser; every calculator and feature is still used in WebKit
    { name: 'webkit', use: { ...devices['iPhone 14'] }, testIgnore: /performance|themes|visual/ },
    // Alone and last, so that other tests do not slow the page down
    { name: 'performance', use: { ...devices['Pixel 7'] }, testMatch: /performance/, dependencies: ['chromium', 'themes', 'webkit'] },
  ],
});
export const FULL = `http://127.0.0.1:${port + 1}`;
