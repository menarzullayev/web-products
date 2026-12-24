import { spawnSync } from 'node:child_process';

/** A second build with every optional feature on, using test IDs. It is never deployed. */
export const TEST_ENV = {
  OUT_DIR: './dist-full',
  PUBLIC_SITE_URL: 'https://sunny.test',
  PUBLIC_INDEXING: 'on',
  PUBLIC_CONTACT_EMAIL: 'hello@sunny.test',
  PUBLIC_OWNER_NAME: 'Test Owner',
  PUBLIC_GOOGLE_VERIFICATION: 'google-code',
  PUBLIC_YANDEX_VERIFICATION: 'yandex-code',
  PUBLIC_MONETAG_VERIFICATION: 'monetag-code',
  PUBLIC_INDEXNOW_KEY: 'test-key-123',
  PUBLIC_GA_ID: 'G-TEST123',
  PUBLIC_CF_BEACON: 'test-token',
  PUBLIC_POPUNDER: 'on',
  PUBLIC_ADS_URL: 'https://frames.test',
  ADS_TEST_PARENT: 'http://127.0.0.1:*',
  PUBLIC_ADS: JSON.stringify([
    { id: 'personal', personalised: true, slots: Object.fromEntries(['box', 'wide', 'tall'].map((s) => [s, `<script src="https://ads.test/personal.js?${s}"></script>`])), popunder: 'https://ads.test/pop.js', adsTxt: ['ads.test, 1, DIRECT'] },
    { id: 'basic', personalised: false, slots: { box: '<script src="https://ads.test/basic.js?box"></script>' } },
  ]),
};
if (process.argv[1]?.includes('build-full')) process.exit(spawnSync('pnpm', ['exec', 'astro', 'build'], { stdio: 'inherit', shell: true, env: { ...process.env, ...TEST_ENV } }).status ?? 1);
