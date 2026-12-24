import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { THEME_IDS } from '@wp/themes';
import { open, panel } from './helpers.ts';

/** One page per layout type. */
const PAGES = ['/percentage-calculator', '/scientific-calculator', '/graphing-calculator', '/gpa-calculator', '/loan-calculator', '/ru/kalkulyator-imt', '/uz/', '/privacy', '/embed/es/unit-converter'];
const use = (page: Page, settings: Record<string, string>) => page.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify(settings));
async function visit(page: Page, url: string, theme: string, mode: string) {
  if (url.startsWith('/embed')) {
    await page.goto(`${url}?_theme=${theme}&_mode=${mode}`);
    await expect(page.locator('.calc[data-ready]')).toBeVisible();
  } else await open(page, url);
  if (url === '/loan-calculator') await expect(page.locator('.chart')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Text cut off by its own box, or a button label outside its button. */
const clipped = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, .btn, h1, h2, .field-label, .result-value, .card-name, .seg, .tab, dt, dd, summary')]
      .filter((e) => e.offsetParent && !e.classList.contains('sr-only') && (e.scrollWidth > e.clientWidth + 1) && getComputedStyle(e).display !== 'inline')
      .map((e) => `${e.className || e.tagName}: ${e.textContent!.slice(0, 40)} (${e.scrollWidth} > ${e.clientWidth})`),
  );

for (const theme of THEME_IDS) {
  test.describe(theme, () => {
    for (const mode of ['light', 'dark'])
      test(`accessible, ${mode}`, async ({ page }) => {
        test.setTimeout(90_000);
        await use(page, { theme, mode, motion: 'on' });
        const found: string[] = [];
        for (const url of PAGES) {
          await visit(page, url, theme, mode);
          const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
          found.push(...violations.map((v) => `${url} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')} ${v.nodes[0]!.failureSummary}`));
        }
        await open(page, PAGES[0]!);
        await panel(page, 'settings');
        const { violations } = await new AxeBuilder({ page }).analyze();
        found.push(...violations.map((v) => `panel ${v.id}: ${v.nodes[0]!.target}`));
        expect(found).toEqual([]);
      });
    test('home: display and keypad on the first screen of a phone', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 700 });
      await page.addInitScript((s) => { localStorage.setItem('wp.settings', s); localStorage.setItem('wp.history', '[{"calc":"loan"}]'); }, JSON.stringify({ theme }));
      await open(page, '/');
      await expect(page.locator('.recent a')).toHaveCount(1);
      for (const part of ['.expr-box', '.keypad']) await expect(page.locator(part)).toBeInViewport({ ratio: 1 });
    });
    test('largest text, both densities, narrow phone: nothing overflows', async ({ page }) => {
      test.setTimeout(90_000);
      const found: string[] = [];
      for (const [density, w] of [['comfortable', 390], ['compact', 320]] as const) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify({ theme, text: 'xlarge', density }));
        for (const url of PAGES.slice(0, 8)) {
          await visit(page, url, theme, 'light');
          const wide = await width(page);
          if (wide > 0) found.push(`${url} ${w}px: page ${wide}px too wide`);
          found.push(...(await clipped(page)).map((c) => `${url} ${w}px: ${c}`));
        }
      }
      expect(found).toEqual([]);
    });
  });
}
