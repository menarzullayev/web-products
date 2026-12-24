import { expect, test, type Page } from '@playwright/test';
import { closePanel, open, panel, setting, stored, value } from './helpers.ts';

const LANGS = ['en', 'es', 'pt', 'ru', 'uz'];
const homeOf = (lang: string) => (lang === 'en' ? '/' : `/${lang}/`);
const expr = (page: Page) => page.locator('#calculator .field-input');
const history = (page: Page, ...ids: string[]) =>
  page.addInitScript((list) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem('wp.history', JSON.stringify(list.map((calc, n) => ({ id: `h${n}`, calc, lang: 'en', values: {}, shown: '1' }))));
    sessionStorage.setItem('seeded', '1');
  }, ids);

test.describe('the calculator on the home page', () => {
  test('works on arrival by key and by keyboard, without taking the focus', async ({ page }) => {
    await open(page, '/');
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    // The example gives way to the first digit
    for (const key of ['7', '×', '6']) await page.locator(`.key[data-key="${key}"]`).click();
    await expect(expr(page)).toHaveValue('7×6');
    await expect(value(page)).toHaveText('42');
    await page.locator('.key[data-key="="]').click();
    await page.locator('.key[data-key="8"]').click();
    await expect(expr(page)).toHaveValue('8');
    await expect(page.locator('.home-full')).toHaveAttribute('href', '/basic-calculator');
  });
  test('takes a physical keyboard, but never what is typed elsewhere', async ({ page }) => {
    await open(page, '/');
    await page.keyboard.type('(2+3)*4');
    await expect(value(page)).toHaveText('20');
    const dialog = await panel(page, 'search');
    await dialog.locator('input').first().focus();
    await page.keyboard.type('99');
    await closePanel(page);
    await expect(expr(page)).toHaveValue('(2+3)*4');
  });
  for (const lang of LANGS)
    test(`display and keypad are on the first screen of a phone, ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 700 });
      await history(page, 'compound-interest', 'standard-deviation', 'savings-goal');
      await open(page, homeOf(lang));
      await expect(page.locator('.recent a')).toHaveCount(3);
      await expect(expr(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.keypad')).toBeInViewport({ ratio: 1 });
    });
  test('stands left of the cards on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, '/');
    const [calc, cards] = [await page.locator('.home-calc').boundingBox(), await page.locator('#cards').boundingBox()];
    expect(calc!.x + calc!.width).toBeLessThan(cards!.x);
    expect(cards!.y).toBeLessThan(calc!.y + calc!.height);
  });
});

test.describe('the last calculators', () => {
  test('are absent on the first visit', async ({ page }) => {
    await open(page, '/');
    await expect(page.locator('#recent')).toBeHidden();
  });
  test('are absent when the browser keeps nothing', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked'); } }));
    await open(page, '/');
    await expect(page.locator('#recent')).toBeHidden();
    await expect(value(page)).toHaveText('620');
  });
  test('are three different ones, newest first, and lead to their pages', async ({ page }) => {
    await history(page, 'loan', 'basic', 'loan', 'constructor', 'triangle', 'bmi-old', 'percentage', 'discount');
    await open(page, '/');
    await expect(page.locator('.recent a')).toHaveText(['Loan', 'Triangle', 'Percentage']);
    await page.locator('.recent a').first().click();
    await expect(page).toHaveURL(/\/loan-calculator$/);
  });
  test('come from a real calculation, and go when the history is cleared', async ({ page }) => {
    await open(page, '/loan-calculator');
    await page.locator('[name=amount]').fill('5000');
    await expect.poll(() => stored(page, 'wp.history')).toHaveLength(1);
    await open(page, '/');
    await expect(page.locator('.recent a')).toHaveText(['Loan']);
    const dialog = await panel(page, 'history');
    page.once('dialog', (d) => d.accept());
    await dialog.locator('[data-act=clear-history]').click();
    await closePanel(page);
    await expect(page.locator('#recent')).toBeHidden();
  });
  test('are not shown when remembering is off', async ({ page }) => {
    await history(page, 'loan');
    await open(page, '/');
    await expect(page.locator('.recent a')).toHaveCount(1);
    await panel(page, 'settings');
    await setting(page, 'remember', 'off');
    await expect(page.locator('#recent')).toBeHidden();
  });
  test('move nothing when they appear', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not report layout shifts');
    await history(page, 'loan', 'triangle', 'percentage');
    await open(page, '/');
    await page.waitForTimeout(500);
    const shift = await page.evaluate(() => new Promise<number>((done) => {
      let sum = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { sum += (e as unknown as { value: number }).value; })).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => done(sum), 100);
    }));
    expect(shift).toBeLessThan(0.01);
  });
});

for (const lang of LANGS)
  test(`the result of every calculator is on the first screen of a phone, ${lang}`, async ({ page, request }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 700 });
    const all = (await (await request.get(`/calculators.${lang}.json`)).json()) as { id: string; url: string }[];
    expect(all).toHaveLength(31);
    for (const { id, url } of all) {
      await page.goto(url);
      await expect(page.locator('.calc[data-ready]')).toBeVisible();
      await expect.soft(page.locator('.result-value, .line-result, canvas').first(), id).toBeInViewport({ ratio: 1 });
    }
  });
