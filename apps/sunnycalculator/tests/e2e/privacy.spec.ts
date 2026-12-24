import { expect, test, type Page } from '@playwright/test';
import { FULL } from '../../playwright.config.ts';
import { adSite, field, open, PCT, value } from './helpers.ts';

/** Stands in for gtag.js: sends everything it is given, so the test sees all that analytics could ever learn. */
const GTAG = `
  const send = (a) => navigator.sendBeacon('https://www.google-analytics.com/g/collect', JSON.stringify([...a]) + ' at ' + location.href + ' from ' + document.referrer);
  window.dataLayer.forEach(send); const push = window.dataLayer.push.bind(window.dataLayer);
  window.dataLayer.push = (a) => (send(a), push(a));`;

async function setup(page: Page, country: string | null, gpc = false) {
  const seen: string[] = [];
  const bodies: string[] = [];
  await page.route(/^https:\/\//, async (r) => {
    const url = r.request().url();
    seen.push(new URL(url).hostname + new URL(url).pathname);
    bodies.push(url + (r.request().postData() ?? '') + JSON.stringify(r.request().headers()));
    await r.fulfill({ contentType: 'text/javascript', body: url.includes('gtag/js') ? GTAG : '' });
  });
  await adSite(page);
  page.on('request', (r) => /^https:\/\/(ads|frames)\.test/.test(r.url()) && seen.push(new URL(r.url()).hostname + new URL(r.url()).pathname));
  await page.route('**/cdn-cgi/trace', (r) => (country ? r.fulfill({ body: `ip=1.1.1.1\nloc=${country}\n` }) : r.abort()));
  if (gpc) await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  return { seen, bodies };
}
const trackers = (seen: string[]) => seen.filter((s) => !s.includes('cloudflareinsights'));
const page1 = FULL + PCT;

for (const country of ['DE', 'GB', 'CH', 'NO', null])
  test(`${country ?? 'unknown region'}: nothing loads before a choice, and refusing is one click`, async ({ page }) => {
    const { seen } = await setup(page, country);
    await open(page, page1);
    await expect(page.locator('#consent form')).toBeVisible();
    await field(page, 'num').fill('300');
    await page.waitForTimeout(1700);
    expect(trackers(seen)).toEqual([]);
    const [yes, no] = [await page.locator('[data-consent=accept]').boundingBox(), await page.locator('[data-consent=refuse]').boundingBox()];
    expect([no!.width, no!.height].map(Math.round)).toEqual([yes!.width, yes!.height].map(Math.round));
    await page.locator('[data-consent=refuse]').click();
    await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
    await page.waitForTimeout(500);
    expect(trackers(seen)).toEqual([]);
    await expect(page.locator('#consent')).toHaveCount(0);
  });

test('after consent analytics and ads load, and the choice can be changed', async ({ page }) => {
  const { seen } = await setup(page, 'FR');
  await open(page, page1);
  await page.locator('[data-consent=accept]').click();
  await expect.poll(() => seen.some((s) => s.includes('gtag/js'))).toBe(true);
  await expect.poll(() => seen.some((s) => s.startsWith('ads.test'))).toBe(true);
  // Requests of the page that still had consent do not count, those of the page after the refusal do
  page.on('framenavigated', (f) => f === page.mainFrame() && (seen.length = 0));
  await page.evaluate(() => (document.documentElement.dataset.old = ''));
  await page.locator('[data-privacy]').click();
  await page.locator('[data-consent=refuse]').click();
  await expect(page.locator('html:not([data-old])')).toBeAttached();
  await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
  await page.waitForTimeout(500);
  expect(trackers(seen)).toEqual([]);
});

test('elsewhere ads and analytics start without a question', async ({ page }) => {
  const { seen } = await setup(page, 'UZ');
  await open(page, page1);
  await expect.poll(() => seen.some((s) => s.includes('gtag/js'))).toBe(true);
  await expect(page.locator('#consent')).toHaveCount(0);
  await page.locator('.ad').first().scrollIntoViewIfNeeded();
  await expect(page.locator('.ad[data-shown]').first()).toBeAttached();
  // The popunder at most once a day
  expect(seen.filter((s) => s === 'ads.test/pop.js')).toHaveLength(1);
  await page.reload();
  await expect(page.locator('.ad iframe').first()).toBeAttached();
  await page.waitForTimeout(300);
  expect(seen.filter((s) => s === 'ads.test/pop.js')).toHaveLength(1);
});

test('Global Privacy Control leaves only networks without personal data', async ({ page }) => {
  const { seen } = await setup(page, 'US', true);
  await open(page, page1);
  await page.locator('.ad').first().scrollIntoViewIfNeeded();
  await expect(page.locator('.ad[data-network]').first()).toHaveAttribute('data-network', 'basic');
  expect(seen.filter((s) => s.startsWith('ads.test')).filter((s) => !s.includes('basic'))).toEqual([]);
  expect(seen.filter((s) => s.startsWith('frames.test')).every((s) => s.includes('basic'))).toBe(true);
});

test('typed values, results, names and link fragments are never sent', async ({ page }) => {
  const { bodies, seen } = await setup(page, 'US');
  await open(page, `${page1}#pct=37.25&num=918273&_theme=swiss`);
  await expect(value(page)).not.toHaveText('36');
  await field(page, 'num').fill('645738');
  await page.keyboard.press('Enter');
  await field(page, 'num').fill('645739');
  await page.keyboard.press('Enter');
  const result = (await value(page).innerText()).replace(/\D/g, '');
  await page.locator('[data-star]').click();
  await page.locator('[data-open=theme]').click();
  await page.locator('dialog [data-value=dark]').last().click();
  await page.locator('dialog [data-setting=mode] [data-value=dark]').click();
  await expect.poll(() => bodies.filter((b) => b.includes('setting_change')).length).toBeGreaterThan(0);
  const sent = bodies.join('\n');
  expect(seen.some((s) => s.includes('g/collect'))).toBe(true);
  expect(sent).not.toMatch(/918273|645738|645739|37[.,]25|num=|pct=/);
  expect(sent.replace(/\D/g, '')).not.toContain(result);
  expect(sent).toContain('"calculator":"percentage"');
  // The page view comes from the configuration; an event of our own would count it twice
  const calls = await page.evaluate(() => (window as unknown as { dataLayer: IArguments[] }).dataLayer.map((a) => [...a]));
  expect(calls.filter((a) => a[0] === 'config')).toEqual([['config', 'G-TEST123', expect.objectContaining({ page_location: page1 })]]);
  expect(calls.filter((a) => a[1] === 'page_view')).toEqual([]);
  // Once per calculator per page view
  expect(bodies.filter((b) => b.includes('g/collect') && b.includes('"calculate"'))).toHaveLength(1);
});

test('a blocked ad or analytics script leaves the calculator alone', async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: 'loc=US\n' }));
  await open(page, page1);
  await field(page, 'num').fill('200');
  await expect(value(page)).toHaveText('30');
});

test('"Found a mistake?" fills in calculator and language, never values', async ({ page }) => {
  await setup(page, 'US');
  await open(page, page1);
  await field(page, 'num').fill('918273');
  const button = page.locator('.mistake [data-mail]');
  expect(await button.getAttribute('data-subject')).toBe('Mistake in Percentage (English)');
  await page.locator('.mistake [data-mail-copy]').click();
  await expect(page.locator('.mistake [data-mail-copy]')).toHaveAttribute('data-copy', 'hello@sunny.test');
});

test('the address of the owner is put together on a click, and reachable by keyboard', async ({ page, request }) => {
  for (const url of ['/privacy', '/uz/shartlar', PCT]) expect(await (await request.get(FULL + url)).text(), url).not.toMatch(/hello@|mailto:/);
  await setup(page, 'US');
  await open(page, `${FULL}/privacy`);
  await expect(page.locator('article')).toContainText('Test Owner');
  await page.locator('article [data-mail]').focus();
  await page.keyboard.press('Enter');
  const link = page.locator('article a[href^="mailto:"]');
  await expect(link).toHaveText('hello@sunny.test');
  await expect(link).toBeFocused();
});

test('without scripts the address is still readable', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${FULL}/privacy`);
  // Text matchers leave out <noscript>, so what is drawn is read
  expect(await page.locator('article').innerText()).toContain('hello (at) sunny (dot) test');
  await expect(page.locator('article [data-mail]').first()).toBeHidden();
  await context.close();
});

test('an error is counted by kind only, without what was typed, and not again and again', async ({ page }) => {
  const { bodies } = await setup(page, 'UZ');
  await open(page, page1);
  await page.waitForFunction(() => document.documentElement.dataset.stats);
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) window.dispatchEvent(new ErrorEvent('error', { error: new TypeError('secret 918273'), message: 'secret 918273', filename: `${location.origin}/_astro/x.js` }));
    window.dispatchEvent(new ErrorEvent('error', { error: new RangeError('x'), filename: 'https://ads.test/a.js' }));
    for (let i = 0; i < 9; i++) window.dispatchEvent(new ErrorEvent('error', { error: Object.assign(new Error('y'), { name: `Kind${'abcdefghi'[i]}` }), filename: `${location.origin}/_astro/x.js` }));
  });
  await expect.poll(() => bodies.filter((b) => b.includes('page_error')).length).toBe(5);
  await page.waitForTimeout(300);
  const sent = bodies.filter((b) => b.includes('page_error'));
  expect(sent).toHaveLength(5);
  expect(sent[0]).toContain('"error":"TypeError"');
  expect(sent[0]).toMatch(/"browser":"(Chrome|Safari)"/);
  expect(sent[0]).toContain('"calculator":"percentage"');
  expect(sent.join()).not.toMatch(/secret|918273|RangeError|x\.js/);
});

test('without consent errors are not counted', async ({ page }) => {
  const { bodies } = await setup(page, 'DE');
  await open(page, page1);
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { error: new TypeError('x'), filename: `${location.origin}/a.js` })));
  await page.waitForTimeout(400);
  expect(bodies.join()).not.toContain('page_error');
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test('the normal build has no trackers at all', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => !r.url().startsWith('http://127.0.0.1') && !/^(data|blob):/.test(r.url()) && outside.push(r.url()));
  await open(page, PCT);
  await page.waitForTimeout(500);
  expect(outside).toEqual([]);
});
