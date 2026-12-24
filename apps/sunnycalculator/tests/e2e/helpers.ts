import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

export const PCT = '/percentage-calculator';
export async function open(page: Page, url: string) {
  await page.goto(url);
  if (await page.locator('#calculator').count()) await expect(page.locator('.calc[data-ready]')).toBeVisible();
  await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
}
export const value = (page: Page) => page.locator('.result-value').first();
export const field = (page: Page, name: string) => page.locator(`#calculator [name="${name}"]`);
export async function panel(page: Page, view: 'theme' | 'settings' | 'history' | 'search' | 'language') {
  await page.locator(`[data-open=${view}]`).first().click();
  await expect(page.locator('dialog.panel')).toBeVisible();
  return page.locator('dialog.panel');
}
export const closePanel = async (page: Page) => {
  // Escape first empties a search box, so the button is used
  await page.locator('.panel-head button').click();
  await expect(page.locator('dialog.panel')).toHaveCount(0);
};
export const setting = (page: Page, name: string, v: string) => page.locator(`dialog [data-setting=${name}] [data-value="${v}"]`).click();
export const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);

/** Draws like a banner network: into a nested about:blank frame, which works only in a frame with an origin of its own. */
export const BANNER = `
  const [w, h] = { box: [300, 250], wide: [728, 90], tall: [160, 600] }[document.currentScript.src.split('?')[1]];
  const f = Object.assign(document.createElement('iframe'), { width: w, height: h, frameBorder: 0 });
  document.body.append(f);
  f.contentDocument.write('<body style="margin:0"><a href="https://shop.test/" style="display:block;height:100%;background:#1c6">ad works</a>');
  f.contentDocument.close();`;
/** The second site with the ad pages, answered from its build with its own headers. Call it after other routes. */
export async function adSite(page: Page, banner = BANNER) {
  const headers = Object.fromEntries(readFileSync('dist-full-ads/_headers', 'utf8').split('\n').filter((l) => l.startsWith('  ')).map((l) => [l.slice(2, l.indexOf(':')), l.slice(l.indexOf(':') + 2)]));
  await page.route('https://ads.test/**', (r) => (r.request().url().includes('.js') ? r.fulfill({ contentType: 'text/javascript', body: banner }) : r.fulfill({ body: '' })));
  await page.route('https://frames.test/**', (r) => r.fulfill({ contentType: 'text/html', headers, body: readFileSync(`dist-full-ads${new URL(r.request().url()).pathname}.html`, 'utf8') }));
}
