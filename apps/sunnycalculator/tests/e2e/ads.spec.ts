import { expect, test, type Page } from '@playwright/test';
import { THEME_IDS } from '@wp/themes';
import { FULL } from '../../playwright.config.ts';
import { adSite, open, PCT } from './helpers.ts';

const LANGS = ['en', 'es', 'pt', 'ru', 'uz'];
const homeOf = (lang: string) => (lang === 'en' ? '/' : `/${lang}/`);
const seenAds = '.ad:visible';
async function visit(page: Page, url: string, banner?: string) {
  await page.route(/^https:\/\//, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await adSite(page, banner);
  await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: 'loc=UZ\n' }));
  await open(page, FULL + url);
}
const scrollThrough = async (page: Page) => {
  for (let i = 0; i < 40; i++) {
    const end = await page.evaluate(() => (scrollBy(0, 500), scrollY + innerHeight >= document.documentElement.scrollHeight - 2));
    await page.waitForTimeout(60);
    if (end) break;
  }
};

test.describe('how much', () => {
  // Without scripts a page is at its shortest: no chart, no table
  test.use({ javaScriptEnabled: false });
  for (const lang of LANGS)
    test(`on a phone ads take at most 30% of the page, and none is on the first screen, ${lang}`, async ({ page, request }) => {
      test.setTimeout(120_000);
      const list = (await (await request.get(`${FULL}/calculators.${lang}.json`)).json()) as { url: string }[];
      expect(list).toHaveLength(31);
      const counts: Record<string, number> = {};
      for (const [w, h] of [[390, 700], [430, 932]] as const) {
        await page.setViewportSize({ width: w, height: h });
        for (const url of [homeOf(lang), ...list.map((x) => x.url)]) {
          await page.goto(FULL + url);
          const m = await page.evaluate(() => {
            const ads = [...document.querySelectorAll('.ad')].map((a) => a.getBoundingClientRect()).filter((r) => r.height);
            return { n: ads.length, share: ads.reduce((s, r) => s + r.height, 0) / document.querySelector('main')!.getBoundingClientRect().height, first: Math.min(...ads.map((r) => r.top)) };
          });
          expect.soft(m.share, `${url} at ${w}`).toBeLessThanOrEqual(0.3);
          if (w === 390) expect.soft(m.first, `${url} first ad`).toBeGreaterThan(700);
          counts[m.n] = (counts[m.n] ?? 0) + 1;
          expect.soft(m.n, url).toBeGreaterThanOrEqual(url === homeOf(lang) ? 2 : 3);
          expect.soft(m.n, url).toBeLessThanOrEqual(url === homeOf(lang) ? 2 : 4);
        }
      }
      console.log(lang, JSON.stringify(counts));
    });
});

test.describe('where', () => {
  test('phone: after the calculator, after the explanation, after the questions, near the end', async ({ page }) => {
    await visit(page, '/loan-calculator');
    const order = await page.evaluate(() => {
      const y = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const ads = [...document.querySelectorAll('.ad')].filter((a) => a.getBoundingClientRect().height).map((a) => a.getBoundingClientRect().top);
      return { ads, calc: y('#calculator').bottom, related: y('.related-below').top, how: y('.how').bottom, faq: y('.faq').bottom, end: y('.trust').bottom };
    });
    expect(order.ads).toHaveLength(4);
    const [a, b, c, d] = order.ads as [number, number, number, number];
    expect(a).toBeGreaterThan(order.calc);
    expect(a).toBeLessThan(order.related);
    expect(b).toBeGreaterThan(order.how);
    expect(c).toBeGreaterThan(order.faq);
    expect(d).toBeGreaterThan(order.end);
  });
  for (const [w, count] of [[1366, 4], [1600, 6]] as const)
    test(`desktop, ${w} px: two in the text, two beside it${w === 1600 ? ', one on each side' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await visit(page, '/loan-calculator');
      await expect(page.locator('.side .ad[data-on=desktop], .side .ad:not([data-on])')).toHaveCount(2);
      expect(await page.evaluate(() => [...document.querySelectorAll('.ad')].filter((a) => a.getBoundingClientRect().height).length)).toBe(count);
    });
  test('home: after the first rows and at the end, whatever the order and the filter', async ({ page }) => {
    await visit(page, '/');
    const at = () => page.evaluate(() => [...document.querySelector('#cards')!.children].findIndex((c) => c.classList.contains('ad-cell')));
    expect(await at()).toBe(6);
    await page.evaluate(() => localStorage.setItem('wp.order', '["age","bmi","tip"]'));
    await page.reload();
    expect(await at()).toBe(6);
    expect(await page.locator('#cards > li').first().getAttribute('data-id')).toBe('age');
    await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
    await expect(async () => {
      await page.locator('[data-arrange]').click();
      await expect(page.locator('#cards[data-arranging]')).toBeAttached({ timeout: 500 });
    }).toPass();
    await page.locator('#cards > [data-id=age] .card-move button').nth(1).click();
    expect(await at()).toBe(6);
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('wp.order')!) as string[])).slice(0, 2)).toEqual(['bmi', 'age']);
  });
  test('none on legal pages, 404, start and embeds', async ({ request }) => {
    for (const url of ['/privacy', '/cookies', '/terms', '/ru/privacy', '/nowhere', '/start', '/embed/en/loan']) expect(await (await request.get(FULL + url)).text(), url).not.toContain('data-ad=');
  });
  test('at least 24 px from everything that can be pressed', async ({ page }) => {
    test.setTimeout(90_000);
    for (const [w, url] of [[390, '/loan-calculator'], [390, PCT], [390, '/'], [1366, '/loan-calculator'], [1366, '/'], [1600, '/basic-calculator']] as const) {
      await page.setViewportSize({ width: w, height: 800 });
      await visit(page, url);
      const near = await page.evaluate(() => {
        const found: string[] = [];
        const press = [...document.querySelectorAll('a, button, input, select, textarea, summary')].filter((e) => e.checkVisibility());
        for (const ad of document.querySelectorAll('.ad-box')) {
          const a = ad.getBoundingClientRect();
          if (a.height)
            for (const e of press) {
              const r = e.getBoundingClientRect();
              const gap = Math.hypot(Math.max(0, r.left - a.right, a.left - r.right), Math.max(0, r.top - a.bottom, a.top - r.bottom));
              if (gap < 24) found.push(`${e.className || e.tagName} ${e.textContent!.slice(0, 20)}: ${gap.toFixed(1)}`);
            }
        }
        return found;
      });
      expect.soft(near, `${url} at ${w}`).toEqual([]);
    }
  });
  test('never over the header, the title, the calculator or its result; and without ads nothing is reserved', async ({ page }) => {
    for (const [w, url] of [[390, PCT], [390, '/'], [1366, '/loan-calculator'], [1600, '/basic-calculator']] as const) {
      await page.setViewportSize({ width: w, height: 800 });
      await visit(page, url);
      const covered = await page.evaluate(() => [...document.querySelectorAll('.ad')].map((a) => a.getBoundingClientRect()).filter((a) => a.height).flatMap((a) =>
        [...document.querySelectorAll('.site-header, h1, #calculator, .result, .keypad')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top;
        }).map((e) => e.className || e.tagName)));
      expect(covered, `${url} at ${w}`).toEqual([]);
      // In reading order every place comes after the calculator
      expect(await page.evaluate(() => [...document.querySelectorAll('.ad')].every((a) => document.querySelector('#calculator')!.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    }
    await open(page, PCT);
    await expect(page.locator('.ad')).toHaveCount(0);
  });
  test('the tall ones stand clear of the content in every theme', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1600, height: 900 });
    for (const theme of THEME_IDS) {
      await page.addInitScript((t) => localStorage.setItem('wp.settings', JSON.stringify({ theme: t })), theme);
      await visit(page, '/loan-calculator');
      const m = await page.evaluate(() => {
        const p = document.querySelector('.page')!.getBoundingClientRect();
        const [l, r] = ['left', 'right'].map((s) => document.querySelector(`.ad[data-on=${s}]`)!.getBoundingClientRect()) as [DOMRect, DOMRect];
        const main = document.querySelector('.calc-grid')!.getBoundingClientRect();
        return { left: main.left - l.right, right: r.left - main.right, wide: document.documentElement.scrollWidth - innerWidth, inside: l.left >= 0 && r.right <= innerWidth, page: p.width };
      });
      expect.soft(m.left, theme).toBeGreaterThanOrEqual(24);
      expect.soft(m.right, theme).toBeGreaterThanOrEqual(24);
      expect.soft(m.wide, theme).toBeLessThanOrEqual(0);
      expect.soft(m.inside, theme).toBe(true);
    }
  });
});

test.describe('the frame', () => {
  test('has an address of its own: the ad draws, but cannot read, move or leave the page', async ({ page }) => {
    await visit(page, PCT);
    await page.evaluate(() => { localStorage.setItem('secret', '1'); document.cookie = 'mine=1'; });
    const place = page.locator(seenAds).first();
    await page.locator('.ad').first().scrollIntoViewIfNeeded();
    await expect(place).toHaveAttribute('data-shown', '');
    const frame = page.frames().find((f) => f.url().startsWith('https://frames.test/'))!;
    const sandbox = (await place.locator('iframe').getAttribute('sandbox'))!;
    expect(sandbox.split(' ').sort()).toEqual(['allow-popups', 'allow-popups-to-escape-sandbox', 'allow-same-origin', 'allow-scripts']);
    const url = page.url();
    const got = await frame.evaluate(() => {
      const refused = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
      const out = {
        origin: location.origin,
        reads: !refused(() => parent.document.title),
        storage: !refused(() => (parent as Window).localStorage.length),
        own: JSON.stringify(localStorage) + document.cookie,
        frame: !refused(() => window.frameElement!.removeAttribute('sandbox')),
      };
      refused(() => (top!.location.href = 'https://shop.test/'));
      refused(() => history.pushState({}, '', '#x'));
      return out;
    });
    expect(got).toEqual({ origin: 'https://frames.test', reads: false, storage: false, own: '{}', frame: false });
    await page.waitForTimeout(400);
    expect(page.url()).toBe(url);
    const box = (await place.locator('iframe').boundingBox())!;
    expect([box.width, box.height]).toEqual([300, 250]);
  });
  test('only places near the screen load', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => r.url().startsWith('https://frames.test/') && asked.push(r.url()));
    await page.setViewportSize({ width: 390, height: 700 });
    await visit(page, '/loan-calculator');
    await page.waitForTimeout(800);
    expect(asked).toEqual([]);
    await scrollThrough(page);
    await expect.poll(() => asked.length).toBe(4);
    await expect(page.locator('.ad[data-shown]')).toHaveCount(4);
  });
  test('a message from elsewhere shows nothing', async ({ page }) => {
    await visit(page, PCT, '');
    await page.locator('.ad').first().scrollIntoViewIfNeeded();
    await expect(page.locator('.ad iframe').first()).toBeAttached();
    await page.evaluate(() => postMessage({ ad: 'shown' }, '*'));
    await page.waitForTimeout(300);
    await expect(page.locator('.ad[data-shown]')).toHaveCount(0);
  });
});

for (const [name, banner] of [['returns nothing', ''], ['fails', 'throw new Error("no ad")']] as const)
  test(`when the network ${name}, no box and no word Advertisement is seen, and nothing moves`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await visit(page, PCT, banner);
    const place = page.locator('.ad').first();
    await place.evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 300));
    await expect(page.locator('.ad iframe').first()).toBeAttached();
    const before = await page.locator('.how').evaluate((e) => e.getBoundingClientRect().top);
    await expect(place).toHaveCSS('visibility', 'hidden');
    await expect(place.locator('iframe')).toHaveCount(0, { timeout: 12_000 });
    await expect(place).toHaveCSS('visibility', 'hidden');
    expect(await page.locator('.how').evaluate((e) => e.getBoundingClientRect().top)).toBe(before);
  });
test('a visitor who refuses ads sees no gaps below the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: 'loc=DE\n' }));
  await page.addInitScript(() => localStorage.setItem('wp.consent', '{"ads":false,"stats":false}'));
  await open(page, FULL + PCT);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.ad')].filter((a) => a.getBoundingClientRect().height).length)).toBe(0);
});
test('ads move nothing', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit does not measure layout shift');
  for (const w of [390, 1600]) {
    await page.setViewportSize({ width: w, height: 800 });
    await visit(page, PCT);
    await scrollThrough(page);
    await page.waitForTimeout(600);
    const shift = await page.evaluate(() => new Promise<number>((done) => {
      let sum = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { sum += (e as unknown as { value: number }).value; })).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => done(sum), 100);
    }));
    expect(shift, String(w)).toBeLessThan(0.02);
  }
});
