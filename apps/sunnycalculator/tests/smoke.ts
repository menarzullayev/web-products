import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Checks the live site. `node tests/smoke.ts https://...` Exits with 1 on any failure. */
const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base) throw new Error('Address missing');
const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? 'PASSED' : 'FAILED'} ${what}`);
  if (!ok) failures.push(what);
};
const LANGS = ['en', 'es', 'ru', 'pt', 'uz'];
const { calculators, pages } = JSON.parse(readFileSync('dist/pages.json', 'utf8')) as { calculators: Record<string, string>; pages: string[] };

const bad: string[] = [];
// An open build has a sitemap with pages in it
const open = new Set([...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)</g)].map((m) => m[1]!));
const wrong: string[] = [];
const queue = [...pages];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const r = await fetch(base + p, { redirect: 'manual' });
      if (r.status !== 200) bad.push(`${p} ${r.status}`);
      const marks = [r.headers.get('x-robots-tag')?.includes('noindex') === true, (await r.text()).includes('content="noindex"')];
      if (marks.some((m) => m === open.has(p))) wrong.push(p);
    }
  }),
);
check(!bad.length, `${pages.length} pages answer 200 ${bad.slice(0, 5)}`);
check(!wrong.length, `${open.size} pages are open to search engines, the other ${pages.length - open.size} say noindex ${wrong.slice(0, 5)}`);
const get = async (p: string) => (await fetch(base + p)).text();
const map = await get('/sitemap.xml');
check((map.match(/<loc>/g) ?? []).length === open.size && (!open.size || (map.match(/hreflang="x-default"/g) ?? []).length === open.size), `the sitemap lists ${open.size} pages with hreflang`);
check((await get('/robots.txt')).includes(`Sitemap: ${base}/sitemap.xml`) === open.size > 0, 'robots.txt names the sitemap when the site is open');
check((await get('/ru/')).includes(`<link rel="canonical" href="${base}/ru/"`), 'canonical points to this address');
check((await fetch(`${base}/does-not-exist`)).status === 404, 'an unknown address answers 404');
const head = async (p: string, h: string) => (await fetch(base + p)).headers.get(h);
check((await head('/percentage-calculator', 'content-security-policy'))?.includes("frame-ancestors 'none'") === true, 'pages cannot be framed');
check((await head('/percentage-calculator', 'content-security-policy'))?.includes("default-src 'none'") === true && (await head('/', 'strict-transport-security')) !== null && (await head('/', 'permissions-policy')) !== null, 'security headers');
const embedded = await head('/embed/en/percentage', 'content-security-policy');
check(embedded?.includes("default-src 'none'") === true && !embedded.includes('frame-ancestors'), 'embeds can be framed');
const code = /data-src="([^"]+)"/.exec(await (await fetch(`${base}/percentage-calculator`)).text())?.[1] ?? '';
check(code.startsWith(`${base}/embed/`) && (await fetch(code)).status === 200, `the embed code leads to a page (${code})`);
const asset = /src="(\/_astro\/[^"]+\.js)"/.exec(await (await fetch(`${base}/`)).text())![1]!;
check((await head(asset, 'cache-control'))?.includes('immutable') === true, 'scripts are kept for a year');
check((await head('/sw.js', 'cache-control'))?.includes('no-cache') === true, 'the service worker is always checked');
const plain = await fetch(`${base.replace('https:', 'http:')}/uz/`, { redirect: 'manual' });
check([301, 308].includes(plain.status) && plain.headers.get('location') === `${base}/uz/`, `http leads to https (${plain.status})`);
const trace = await (await fetch(`${base}/cdn-cgi/trace`)).text();
check(/^loc=[A-Z]{2}$/m.test(trace), 'the region address answers');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && /Content Security Policy/.test(m.text()) && errors.push(m.text()));
for (const lang of LANGS) {
  await page.goto(base + calculators[lang]);
  await page.locator('.calc[data-ready]').waitFor();
  await page.locator('[name=pct]').fill('25');
  await page.locator('[name=num]').fill('80');
  check((await page.locator('.result-value').innerText()) === '20', `a calculator works in ${lang}`);
}
await page.goto(base + calculators.en);
await page.locator('html[data-chrome=ready]').waitFor();
await page.locator('[data-open=theme]').click();
await page.locator('dialog [data-value=glass]').click();
await page.locator('html[data-theme=glass]').waitFor();
await page.reload();
check((await page.locator('html').getAttribute('data-theme')) === 'glass', 'the theme changes and is remembered');
await page.evaluate(() => navigator.serviceWorker.ready);
// The background download after the first visit
let saved = false;
for (let i = 0; i < 60 && !saved; i++) {
  await page.waitForTimeout(500);
  saved = await page.evaluate(async (urls) => (await Promise.all(urls.map((u) => caches.match(u)))).every(Boolean), pages.filter((p) => /^\/[a-z-]+-calculator$/.test(p)));
}
check(saved, 'the calculators are saved for offline use');
await context.setOffline(true);
await page.goto(`${base}/age-calculator`);
await page.locator('.calc[data-ready]').waitFor();
check(/\d/.test(await page.locator('.result-value').innerText()), 'another calculator opens offline');
await page.goto(`${base}/graphing-calculator`);
await page.locator('canvas[data-painted]').waitFor();
// The points are searched a moment after the curve is drawn
check(await page.locator('.graph-points', { hasText: 'x = 3' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'the graph works offline');
await context.setOffline(false);
await page.goto(`${base}/scientific-calculator`);
await page.locator('math-field').first().waitFor();
check((await page.locator('.line-result').first().innerText()).includes('16.5'), 'the notebook opens with natural entry');
check(!errors.length, `no page errors ${errors.slice(0, 3)}`);
await browser.close();
console.log(failures.length ? `${failures.length} FAILED` : 'All passed');
process.exitCode = failures.length ? 1 : 0;
