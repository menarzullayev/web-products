import { expect, test } from '@playwright/test';
import { FULL } from '../../playwright.config.ts';
import { field, open, PCT } from './helpers.ts';

test('embed: works in a frame, with its theme, without storage, ads or trackers', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => !r.url().startsWith(FULL) && !r.url().startsWith('data:') && outside.push(r.url()));
  await page.goto(`${FULL}/embed/en/loan?_theme=swiss&_accent=2`);
  await expect(page.locator('.calc[data-ready]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'swiss');
  await expect(page.locator('html')).toHaveAttribute('data-accent', '2');
  await field(page, 'amount').fill('5000');
  await page.waitForTimeout(1700);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await expect(page.locator('.ad, [data-act=share], .site-header')).toHaveCount(0);
  await expect(page.locator('.embed-credit a')).toHaveAttribute('rel', /nofollow/);
  expect(outside).toEqual([]);
});

test('only embeds may be framed', async ({ page, request }) => {
  expect((await request.get(PCT)).headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect((await request.get('/embed/en/percentage')).headers()['content-security-policy']).not.toContain('frame-ancestors');
  await page.goto('/embed/en/percentage');
  const origin = new URL(page.url()).origin;
  await page.setContent(`<iframe id="a" src="${origin}/embed/en/percentage"></iframe>`);
  await expect(page.frameLocator('#a').locator('.result-value')).toHaveText('36');
});

test('embed code follows the chosen theme and accent', async ({ page }) => {
  await open(page, PCT);
  await page.locator('.embed-code summary').click();
  await page.locator('.embed-code [name=theme]').selectOption('glass');
  await page.locator('.embed-code [name=accent]').selectOption('4');
  await expect(page.locator('.embed-code textarea')).toHaveValue(/<iframe src="https:\/\/[^"]+\/embed\/en\/percentage\?_theme=glass&amp;_accent=4"/);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('all calculators of the language open without a connection, and themes change', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright cannot switch WebKit offline while a service worker answers');
    await open(page, '/uz/foiz-kalkulyatori');
    const count = () => page.evaluate(async () => {
      const name = (await caches.keys())[0];
      return name ? (await (await caches.open(name)).keys()).filter((r) => new URL(r.url).pathname.startsWith('/uz/')).length : 0;
    });
    await expect.poll(count, { timeout: 20_000 }).toBeGreaterThanOrEqual(35);
    await context.setOffline(true);
    await page.goto('/uz/kredit-kalkulyatori');
    await expect(page.locator('.calc[data-ready]')).toBeVisible();
    await expect(page.locator('.chart svg')).toBeVisible();
    await page.goto('/uz/');
    await expect(page.locator('#cards > li')).toHaveCount(31);
    await page.locator('[data-open=theme]').click();
    await page.locator('dialog [data-value=soft]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'soft');
    await expect(page.locator('.ad')).toHaveCount(0);
  });
  test('the service worker registers in every browser and never forces an update', async ({ page, request }) => {
    const code = await (await request.get('/sw.js')).text();
    expect(code).not.toMatch(/skipWaiting\(/);
    await open(page, PCT);
    expect(await page.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active))).toBe(true);
  });
});

test('the installed app opens the chosen calculator', async ({ page }) => {
  await page.goto('/start?l=uz');
  await expect(page).toHaveURL(/\/uz\/$/);
  await page.evaluate(() => localStorage.setItem('wp.start', '"age"'));
  await page.goto('/start?l=en');
  await expect(page).toHaveURL(/\/age-calculator$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#cards')).toBeVisible();
});
