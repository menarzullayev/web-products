import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { field, open, panel, PCT, setting, stored, value } from './helpers.ts';

test('copy puts the shown result on the clipboard', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, PCT);
  await page.locator('[data-act=copy]').click();
  await expect(page.locator('.result-message')).toHaveText(browserName === 'chromium' ? 'Copied' : /Copied|36/);
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('36');
});

/** Reads the link that Share would hand to the system. */
const sharing = `Object.defineProperty(navigator, 'share', { value: async (d) => { window.shared = d.url } })`;
test('a shared link carries values and theme for this visit only', async ({ page, context }) => {
  await page.addInitScript(sharing);
  await open(page, PCT);
  await panel(page, 'theme');
  await setting(page, 'theme', 'swiss');
  await page.keyboard.press('Escape');
  await page.locator('[data-mode=change]').click();
  await field(page, 'from').fill('80');
  await field(page, 'to').fill('130');
  await page.locator('[data-act=share]').click();
  const url = await page.waitForFunction(() => (window as unknown as { shared?: string }).shared).then((h) => h.jsonValue());
  expect(new URL(url!).search).toBe('');
  expect(url).toContain('#');
  await page.evaluate(() => localStorage.clear());
  const visitor = await context.newPage();
  await open(visitor, url!);
  await expect(value(visitor)).toHaveText('+62.5%');
  await expect(visitor.locator('html')).toHaveAttribute('data-theme', 'swiss');
  expect(visitor.url()).not.toContain('#');
  expect(await stored(visitor, 'wp.settings')).toBeNull();
  await visitor.reload();
  await expect(visitor.locator('html')).toHaveAttribute('data-theme', 'bento');
});

test('health links warn first', async ({ page }) => {
  await page.addInitScript(sharing);
  await open(page, '/bmi-calculator');
  let question = '';
  page.once('dialog', (d) => ((question = d.message()), d.dismiss()));
  await page.locator('[data-act=share]').click();
  await expect.poll(() => question).toContain('Anyone with the link');
  expect(await page.evaluate(() => (window as unknown as { shared?: string }).shared)).toBeUndefined();
});

test('malformed links are harmless', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const hash of ['#pct=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&num=5', `#num=${'9'.repeat(5000)}`, '#mode=evil&_theme=../../x&_accent=99', '#%E0%A4%A', '#__proto__=1&constructor=2&pct=']) {
    await page.goto('about:blank');
    await open(page, PCT + hash);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'bento');
    await expect(page.locator('.calc img')).toHaveCount(0);
  }
  await page.goto('about:blank');
  await open(page, `${PCT}#pct=20&num=50`);
  await expect(value(page)).toHaveText('10');
  expect(errors).toEqual([]);
});

test('invalid input shows a message beside the field and no stale result', async ({ page }) => {
  await open(page, PCT);
  await field(page, 'num').fill('12abc3');
  await expect(page.locator('.field[data-invalid] .field-error')).toContainText('Enter a number');
  await expect(value(page)).toHaveCount(0);
  await expect(page.locator('[data-act=copy]')).toBeDisabled();
  await field(page, 'num').fill('');
  await expect(page.locator('.field-error')).toHaveCount(0);
  await expect(page.locator('.result-empty')).toBeVisible();
  await page.locator('[data-mode=change]').click();
  await field(page, 'from').fill('0');
  await expect(page.locator('.field-error')).toContainText('undefined');
});

test('loan: schedule, chart, CSV and comparison agree', async ({ page }) => {
  await open(page, '/loan-calculator');
  await field(page, 'amount').fill('100000');
  await field(page, 'rate').fill('6');
  await field(page, 'years').fill('30');
  await expect(value(page)).toHaveText('$599.55');
  await expect(page.locator('.chart svg')).toHaveAttribute('aria-label', /.+/);
  const rows = page.locator('.extra .table-wrap tbody tr');
  await expect(rows).toHaveCount(360);
  await expect(rows.filter({ visible: true })).toHaveCount(12);
  await expect(rows.last().locator('td').last()).toHaveText('$0.00');
  // The payment is the same every month: a phone leaves it out, the file keeps it
  await expect(page.locator('.extra th.wide-only')).toBeHidden();
  expect(await page.locator('.extra .table-wrap').first().evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=csv]').click()]);
  const lines = readFileSync(await file.path(), 'utf8').replace(/^\ufeff/, '').trim().split('\r\n').map((l) => l.split(','));
  expect(lines).toHaveLength(361);
  expect(lines[0]).toHaveLength(5);
  const at = lines[0]!.findIndex((h) => /principal/i.test(h));
  expect(lines.slice(1).reduce((n, l) => n + Math.round(Number(l[at]) * 100), 0)).toBe(10_000_000);
  await page.locator('[data-act=compare]').click();
  await page.locator('.compare [name=rate]').fill('5');
  await expect(page.locator('.compare tbody tr').first()).toContainText('$536.82');
  await expect(page.locator('.compare tbody tr').first()).toContainText('−$62.73');
});

test('image: a PNG in the colours of the theme', async ({ page }) => {
  await open(page, PCT);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=image]').click()]);
  const png = readFileSync(await file.path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 470]);
  expect(png.length).toBeGreaterThan(10_000);
});

test('print shows the calculation without ads, buttons or navigation', async ({ page }) => {
  await open(page, '/loan-calculator');
  await expect(page.locator('.extra .table-wrap')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  for (const s of ['.header-actions', '.site-footer', '.result-actions', '.calc-tools', '.related', '.faq', '.embed-code', '.trust', '.cite']) await expect(page.locator(s).first()).toBeHidden();
  await expect(value(page)).toBeVisible();
  await expect(page.locator('.extra .table-wrap tbody tr').last()).toBeVisible();
  const colours = await page.locator('.result').first().evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
  expect(colours).toEqual(['rgb(255, 255, 255)', 'rgb(0, 0, 0)']);
});

test('floating window moves the calculator and brings it back', async ({ page, browserName }) => {
  if (browserName === 'webkit') {
    await open(page, PCT);
    return expect(page.locator('[data-act=float]')).toHaveCount(0);
  }
  // A same-origin frame stands in for the system window, which a test cannot close
  await page.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', {
      configurable: true,
      value: {
        requestWindow: async () => {
          const f = document.createElement('iframe');
          f.id = 'pip';
          document.body.append(f);
          return f.contentWindow;
        },
      },
    });
  });
  await open(page, PCT);
  await page.locator('[data-act=float]').click();
  const pip = page.frameLocator('#pip');
  await pip.locator('[name=num]').fill('1000');
  await expect(pip.locator('.result-value')).toHaveText('150');
  await expect(page.locator('#calculator .calc')).toHaveCount(0);
  await page.evaluate(() => (document.getElementById('pip') as HTMLIFrameElement).contentWindow!.dispatchEvent(new Event('pagehide')));
  await expect(page.locator('#calculator .result-value')).toHaveText('150');
});

test('keypad: precedence, brackets, clear and back', async ({ page }) => {
  await open(page, '/basic-calculator');
  const key = (k: string) => page.locator(`[data-key="${k}"]`).click();
  await key('clear');
  await expect(page.locator('.result-empty')).toBeVisible();
  for (const k of ['7', '×', '()', '2', '+', '3', '()', '9', 'back']) await key(k);
  await expect(value(page)).toHaveText('35');
  await key('=');
  await expect(field(page, 'expr')).toHaveValue('35');
});
