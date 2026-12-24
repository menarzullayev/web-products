import { expect, test } from '@playwright/test';
import { THEME_IDS } from '@wp/themes';
import { open } from './helpers.ts';

/** One page per layout type in every theme. New pictures: `pnpm e2e visual --update-snapshots`, then look at them. */
const PAGES = { fields: '/percentage-calculator', keypad: '/basic-calculator', rows: '/gpa-calculator', home: '/', text: '/terms' };

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
test.skip(process.platform !== 'win32', 'The reference pictures were made with Chromium on Windows; fonts are drawn differently elsewhere');
for (const theme of THEME_IDS)
  for (const mode of ['light', 'dark'])
    test(`${theme} ${mode}`, async ({ page }) => {
      // The light behind the page follows the clock
      await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
      await page.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify({ theme, mode, motion: 'on' }));
      for (const [name, url] of Object.entries(PAGES)) {
        await open(page, url);
        await page.evaluate(() => document.fonts.ready);
        await expect.soft(page).toHaveScreenshot(`${name}-${theme}-${mode}.png`, { maxDiffPixelRatio: 0.01 });
      }
    });
