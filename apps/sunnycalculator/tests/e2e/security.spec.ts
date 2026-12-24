import { expect, test, type Page } from '@playwright/test';
import { THEME_IDS } from '@wp/themes';
import { FULL } from '../../playwright.config.ts';

const LANGS = ['en', 'es', 'ru', 'pt', 'uz'];
/** Collects what the browser refuses because of the security policy. */
async function watch(page: Page) {
  const seen: string[] = [];
  await page.exposeFunction('refused', (s: string) => seen.push(s));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { refused: (s: string) => void }).refused(`${location.pathname} ${e.violatedDirective} ${e.blockedURI}`)));
  return seen;
}

for (const lang of LANGS)
  test(`the security policy refuses nothing on any page or embed: ${lang}`, async ({ page, request }) => {
    test.setTimeout(120_000);
    const seen = await watch(page);
    const list = (await (await request.get(`/calculators.${lang}.json`)).json()) as { id: string; url: string }[];
    const home = lang === 'en' ? '/' : `/${lang}/`;
    for (const url of [home, '/start', '/does-not-exist', ...list.map((c) => c.url), ...list.map((c) => `/embed/${lang}/${c.id}`)]) {
      await page.goto(url);
      if (/calc|kalk|embed|convert/.test(url)) await page.locator('.calc[data-ready]').waitFor();
    }
    expect(seen).toEqual([]);
  });

test('themes, panels, natural entry, pictures and links work under the policy', async ({ page }) => {
  test.setTimeout(90_000);
  const seen = await watch(page);
  for (const theme of THEME_IDS) {
    await page.goto('about:blank');
    await page.goto(`/loan-calculator#_theme=${theme}`);
    await page.locator('.chart svg').waitFor();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.evaluate(() => document.fonts.ready);
  }
  await page.locator('html[data-chrome=ready]').waitFor();
  for (const view of ['theme', 'settings', 'history', 'search', 'language']) {
    await page.locator(`[data-open=${view}]`).first().click();
    await page.locator('dialog.panel').waitFor();
    await page.locator('.panel-head button').click();
  }
  await Promise.all([page.waitForEvent('download'), page.locator('[data-act=image]').click()]);
  for (const url of ['/scientific-calculator', '/graphing-calculator']) {
    await page.goto(url);
    await page.locator('math-field').first().waitFor({ timeout: 15_000 });
  }
  await Promise.all([page.waitForEvent('download'), page.locator('[data-act=image]').click()]);
  expect(seen).toEqual([]);
});

test('analytics and ads fit the policy; an unknown script does not run', async ({ page }) => {
  const seen = await watch(page);
  await page.route(/^https:\/\//, (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('ads.test/basic') || r.request().url().includes('ads.test/personal') ? 'document.body.append("ad works")' : '' }));
  await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: 'loc=UZ\n' }));
  await page.goto(`${FULL}/percentage-calculator`);
  await expect(page.frameLocator('.ad iframe').locator('body')).toContainText('ad works');
  await page.waitForTimeout(500);
  expect(seen).toEqual([]);
  await page.evaluate(() => {
    const s = document.createElement('script');
    s.src = 'https://evil.test/x.js';
    document.head.append(s, Object.assign(document.createElement('script'), { textContent: 'window.bad = 1' }));
  });
  await expect.poll(() => seen.length).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => (window as unknown as { bad?: number }).bad)).toBeUndefined();
});

test('headers', async ({ request }) => {
  const h = (await request.get('/percentage-calculator')).headers();
  expect(h['strict-transport-security']).toBe('max-age=31536000');
  expect(h['permissions-policy']).toContain('camera=()');
  expect(h['content-security-policy']).toMatch(/default-src 'none'.*frame-ancestors 'none'/);
  expect(h['content-security-policy']).not.toMatch(/script-src[^;]*unsafe/);
  expect((await request.get('/embed/en/percentage')).headers()['content-security-policy']).not.toContain('frame-ancestors');
  expect((await request.get(`${FULL}/ad/basic-top`)).headers()['content-security-policy']).toBe("frame-ancestors 'self'");
});
