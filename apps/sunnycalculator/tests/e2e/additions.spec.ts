import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { THEME_IDS } from '@wp/themes';
import { FULL } from '../../playwright.config.ts';
import { field, open, panel, PCT, setting, stored, value } from './helpers.ts';

const press = async (page: Page, ...keys: string[]) => {
  for (const k of keys) await page.locator(`.pad [data-key="${k}"]`).click();
};
const line = (page: Page, n: number) => page.locator(`[data-line="${n}"] .line-result output`);
/** Plain text entry, so that a test can fill a line. */
const plain = (page: Page) => page.addInitScript(() => localStorage.getItem('wp.natural') ?? localStorage.setItem('wp.natural', 'false'));

test.describe('common mistakes', () => {
  test('7,5 is seven and a half, also inside a calculation', async ({ page }) => {
    await open(page, '/ru/kalkulyator-procentov');
    await field(page, 'num').fill('7,5');
    await field(page, 'pct').fill('100');
    await expect(value(page)).toHaveText('7,5');
    await open(page, '/basic-calculator');
    await field(page, 'expr').fill('7,5+1');
    await expect(value(page)).toHaveText('8.5');
  });
  test('30000000000+1 keeps its last digit', async ({ page }) => {
    await open(page, '/basic-calculator');
    await field(page, 'expr').fill('30000000000+1');
    await expect(value(page)).toHaveText('30,000,000,001');
  });
  test('a shortened result shows and copies every digit', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, '/basic-calculator');
    await field(page, 'expr').fill('2÷3');
    await page.locator('[data-act=digits]').click();
    await expect(value(page)).toHaveText(/^≈0\.6{20,}7?$/);
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^0\.6{20,}/);
  });
  test('a change from 0 gives a message and nothing else', async ({ page }) => {
    await open(page, PCT);
    await page.locator('[data-mode=change]').click();
    await field(page, 'from').fill('0');
    await expect(page.locator('.field-error').first()).toContainText('undefined');
    await expect(page.locator('body')).not.toContainText('Infinity');
  });
  test('a mortgage without interest', async ({ page }) => {
    await open(page, '/mortgage-calculator');
    await field(page, 'price').fill('135000');
    await field(page, 'down').fill('0');
    await field(page, 'rate').fill('0');
    await expect(value(page)).toHaveText('$375.00');
  });
  for (const [width, langs] of [[320, ['uz']], [360, ['en', 'ru', 'uz']], [390, ['en', 'ru', 'uz']], [768, ['ru']], [1366, ['en']]] as const)
    test(`nothing is wider than a ${width} px screen`, async ({ page, request }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 800 });
      for (const lang of langs)
        for (const c of (await (await request.get(`/calculators.${lang}.json`)).json()) as { url: string }[]) {
          await page.goto(c.url);
          await page.locator('.calc[data-ready]').waitFor();
          const out = await page.evaluate(() => {
            const w = document.documentElement.clientWidth;
            const cut = [...document.querySelectorAll('#calculator :is(input, select, button, output)')].filter((e) => !e.closest('.table-wrap') && e.getBoundingClientRect().right > w + 0.5).map((e) => e.outerHTML.slice(0, 90));
            return [document.documentElement.scrollWidth > w ? 'page' : '', ...cut].filter(Boolean);
          });
          expect(out, `${c.url} at ${width}`).toEqual([]);
        }
    });
});

test.describe('currency', () => {
  test('examples follow the symbol, a typed amount never changes', async ({ page }) => {
    await open(page, '/mortgage-calculator');
    await field(page, 'price').fill('250000');
    await panel(page, 'settings');
    await setting(page, 'currency', 'soʻm');
    await page.keyboard.press('Escape');
    await expect(field(page, 'price')).toHaveValue('250000');
    await expect(field(page, 'down')).toHaveValue('300000000');
  });
});

test.describe('units', () => {
  test('one field changes its unit, the others stay', async ({ page }) => {
    await open(page, '/ru/kalkulyator-imt');
    await expect(field(page, 'weight')).toHaveValue('70');
    await field(page, 'weight_u').selectOption('lb');
    await expect(field(page, 'weight')).toHaveValue('154,324');
    await expect(field(page, 'height')).toHaveValue('175');
    await expect(value(page)).toHaveText('≈22,86');
    await field(page, 'weight_u').selectOption('kg');
    await expect(field(page, 'weight')).toHaveValue('70');
  });
  test('a loan in months, kept after a reload', async ({ page }) => {
    await open(page, '/loan-calculator');
    await field(page, 'years_u').selectOption('mo');
    await expect(field(page, 'years')).toHaveValue('60');
    await field(page, 'years').fill('36');
    await expect(value(page)).toHaveText('$622.12');
    await page.waitForTimeout(1700);
    await page.reload();
    await expect(field(page, 'years')).toHaveValue('36');
    await expect(field(page, 'years_u')).toHaveValue('mo');
    await expect(value(page)).toHaveText('$622.12');
  });
});

test('mortgage: full monthly cost with a breakdown as picture and text', async ({ page }) => {
  await open(page, '/mortgage-calculator');
  await page.locator('.more-fields summary').click();
  await field(page, 'tax_u').selectOption('%');
  await field(page, 'tax').fill('1.2');
  await field(page, 'fee').fill('50');
  await expect(value(page)).toHaveText('$1,516.96');
  await expect(page.locator('.result-more')).toContainText('$1,866.96');
  const rows = page.locator('.parts tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2)).toContainText('$300.00');
  await expect(page.locator('.parts .scale-bar i')).toHaveCount(4);
});

test('percentage: the questions work as sentences', async ({ page }) => {
  await open(page, PCT);
  const s = page.locator('[data-sentence=whole]');
  await s.locator('input').nth(0).fill('45');
  await s.locator('input').nth(1).fill('30');
  await expect(s.locator('output')).toHaveText('150');
  await expect(page.locator('[data-mode=whole]')).toHaveAttribute('aria-pressed', 'true');
  await expect(value(page)).toHaveText('150');
});

test('BMI: a scale with the class as text; under 20 only the number and advice', async ({ page }) => {
  await open(page, '/bmi-calculator');
  await expect(page.locator('.scale-now')).toContainText('Normal range');
  await field(page, 'age').fill('15');
  await expect(page.locator('.scale')).toHaveCount(0);
  await expect(page.locator('.result-more')).toHaveCount(0);
  await expect(page.locator('.calc .note').first()).toContainText('ask a doctor');
});

test('working backwards changes nothing until asked', async ({ page }) => {
  await open(page, '/loan-calculator');
  await page.locator('.reverse summary').click();
  await page.locator('#reverse-target').fill('300');
  await page.locator('#reverse-field').selectOption('amount');
  await expect(page.locator('.reverse-out strong')).toContainText('$14,97');
  await expect(field(page, 'amount')).toHaveValue('20000');
  await page.locator('[data-act=reverse-apply]').click();
  await expect(value(page)).toHaveText('$300.00');
  await page.locator('#reverse-field').selectOption('rate');
  await page.locator('#reverse-target').fill('5');
  await expect(page.locator('.reverse-out .field-error')).toBeVisible();
  await expect(page.locator('[data-act=reverse-apply]')).toHaveCount(0);
});

test('percent key says what it did', async ({ page }) => {
  await open(page, '/basic-calculator');
  for (const [expr, result, note] of [['100+10%', '110', '10 was added to 100'], ['100−10%', '90', '10 was subtracted from 100'], ['100×10%', '10', ''], ['100÷10%', '1,000', ''], ['10%', '0.1', '']] as const) {
    await field(page, 'expr').fill(expr);
    await expect(value(page), expr).toHaveText(result);
    if (note) await expect(page.locator('.calc .note')).toContainText(note);
    else await expect(page.locator('.calc .note')).toHaveCount(0);
  }
});

test.describe('search', () => {
  for (const [url, typed, id] of [['/', 'morgage', '/mortgage-calculator'], ['/', 'vat', '/sales-tax-calculator'], ['/uz/', 'фоиз', '/uz/foiz-kalkulyatori'], ['/uz/', "o'rtacha", '/uz/ortacha-qiymat-kalkulyatori'], ['/ru/', 'ипотка', '/ru/ipotechnyj-kalkulyator'], ['/es/', 'hipoteca', '/es/calculadora-de-hipoteca']] as const)
    test(`${url} "${typed}"`, async ({ page, request }) => {
      const lang = /^\/(..)\//.exec(url)?.[1] ?? 'en';
      const list = (await (await request.get(`/calculators.${lang}.json`)).json()) as { id: string; url: string }[];
      const want = { '/mortgage-calculator': 'mortgage', '/sales-tax-calculator': 'sales-tax', '/uz/foiz-kalkulyatori': 'percentage', '/uz/ortacha-qiymat-kalkulyatori': 'average', '/ru/ipotechnyj-kalkulyator': 'mortgage', '/es/calculadora-de-hipoteca': 'mortgage' }[id];
      await open(page, url);
      const p = await panel(page, 'search');
      await p.locator('input[type=search]').fill(typed);
      await expect(p.locator('.list a').first()).toHaveAttribute('href', list.find((c) => c.id === want)!.url);
    });
});

test.describe('was this helpful', () => {
  const run = async (page: Page, country: string) => {
    const bodies: string[] = [];
    await page.route(/^https:\/\//, (r) => (bodies.push(r.request().url()), r.fulfill({ contentType: 'text/javascript', body: '' })));
    await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: `loc=${country}\n` }));
    await open(page, FULL + PCT);
  };
  test('one event with calculator, language and answer', async ({ page }) => {
    await run(page, 'UZ');
    await page.locator('[data-answer=no]').click();
    await expect(page.locator('[data-thanks]')).toHaveText('Thank you for your answer.');
    await expect(page.locator('[data-answer]')).toHaveCount(0);
    const events = await page.evaluate(() => (window as unknown as { dataLayer: IArguments[] }).dataLayer.map((a) => [...a]).filter((a) => a[1] === 'helpful'));
    expect(events).toHaveLength(1);
    expect(events[0]![2]).toMatchObject({ calculator: 'percentage', answer: 'no', language: 'en' });
  });
  test('not asked while analytics is not allowed, or absent', async ({ page }) => {
    await run(page, 'DE');
    await page.locator('[data-consent=refuse]').click();
    await expect(page.locator('html[data-chrome=ready]')).toBeAttached();
    await page.waitForTimeout(400);
    await expect(page.locator('.helpful')).toBeHidden();
    await open(page, PCT);
    await expect(page.locator('.helpful')).toHaveCount(0);
  });
});

test('the citation is copied with title, address and date', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit gives tests no access to the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, PCT);
  await page.locator('.cite button').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Percentage Calculator.*SunnyCalculator, .*20\d\d\. https:\/\/\S+\/percentage-calculator$/);
});

test('ads: never above the inputs, over the calculator or moving it', async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.fulfill({ contentType: 'text/javascript', body: 'document.body.style.background="red"' }));
  await page.route('**/cdn-cgi/trace', (r) => r.fulfill({ body: 'loc=UZ\n' }));
  await open(page, FULL + PCT);
  await expect(page.locator('.ad iframe')).toHaveCount(1);
  await page.waitForTimeout(500);
  const shift = await page.evaluate(() => new Promise<number>((done) => {
    let sum = 0;
    if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return done(0);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (sum += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
    setTimeout(() => done(sum), 100);
  }));
  expect(shift).toBeLessThan(0.1);
  const covered = await page.evaluate(() => {
    const ad = document.querySelector('.ad')!.getBoundingClientRect();
    return [...document.querySelectorAll('.site-header, h1, #calculator, .result, .keypad')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.left < ad.right && r.right > ad.left && r.top < ad.bottom && r.bottom > ad.top;
    }).map((e) => e.className || e.tagName);
  });
  expect(covered).toEqual([]);
  // In reading order the slot comes after the calculator, and without ads nothing is reserved
  expect(await page.evaluate(() => !!(document.querySelector('#calculator')!.compareDocumentPosition(document.querySelector('.ad')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await open(page, PCT);
  await expect(page.locator('.ad')).toHaveCount(0);
});

test('the page stays in place when the web fonts arrive late, in every theme', async ({ browser, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit does not measure layout shift');
  const moved = await Promise.all(THEME_IDS.map(async (theme) => {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    await page.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify({ theme }));
    await page.route(/woff2/, async (r) => {
      await new Promise((done) => setTimeout(done, 900));
      await r.continue();
    });
    await page.goto(PCT);
    await page.waitForTimeout(2500);
    const sum = await page.evaluate(() => new Promise<number>((done) => {
      let n = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (n += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => done(n), 100);
    }));
    await page.close();
    return `${theme} ${sum.toFixed(3)}`;
  }));
  console.log(moved.join(', '));
  expect(moved.filter((m) => Number(m.split(' ')[1]) >= 0.1)).toEqual([]);
});

test.describe('notebook', () => {
  const S = '/scientific-calculator';
  test('lines follow a change above them; undo, redo and clear', async ({ page }) => {
    await plain(page);
    await open(page, S);
    await page.locator('#line-1').fill('5×4');
    await expect(line(page, 2)).toHaveText('10');
    await page.locator('#line-2').press('Enter');
    await expect(page.locator('#line-3')).toBeFocused();
    await page.locator('#line-3').fill('ans+1');
    await expect(line(page, 3)).toHaveText('11');
    await page.locator('#line-1').fill('6×4');
    await expect(line(page, 3)).toHaveText('13');
    await page.locator('[data-act=undo]').click();
    await expect(line(page, 1)).toHaveText('20');
    await page.locator('[data-act=redo]').click();
    await expect(line(page, 1)).toHaveText('24');
    await page.locator('[data-act=clear-all]').click();
    await expect(page.locator('.line')).toHaveCount(1);
    await page.locator('[data-act=undo]').click();
    await expect(line(page, 3)).toHaveText('13');
  });
  test('work survives a reload; a shared link brings the lines', async ({ page, context }) => {
    await plain(page);
    await open(page, S);
    await page.locator('#line-1').fill('√(81)');
    await page.reload();
    await expect(line(page, 1)).toHaveText('9');
    await expect(page.locator('#line-1')).toHaveValue('√(81)');
    const other = await context.newPage();
    await open(other, `${S}#${new URLSearchParams({ expr: '2^10\nans−24', mode: 'rad' })}`);
    await expect(line(other, 2)).toHaveText('1,000');
    expect(other.url()).not.toContain('#');
  });
  test('the keypad types, and an operator continues from the line above', async ({ page }) => {
    await plain(page);
    await open(page, S);
    await page.locator('[data-act=clear-all]').click();
    await press(page, '7', '×', '6', 'enter');
    await expect(page.locator('#line-2')).toBeFocused();
    await press(page, '+');
    await expect(page.locator('#line-2')).toHaveValue('ans+');
    await press(page, '8');
    await expect(line(page, 2)).toHaveText('50');
    await press(page, 'back', 'back', 'back');
    await expect(page.locator('#line-2')).toHaveValue('');
  });
  test('natural entry by keypad and by keyboard', async ({ page }) => {
    await open(page, S);
    await expect(page.locator('math-field').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-act=clear-all]').click();
    // MathLive moves the focus one timer tick later
    const focused = (n: number) => expect(page.locator(`#line-${n}`)).toBeFocused();
    await focused(1);
    await press(page, '1', '÷', '4', 'right', '+');
    if (await page.locator('.pad-side').isVisible()) await page.locator('.pad-side').click();
    await press(page, '√(');
    if (await page.locator('.pad-side').isVisible()) await page.locator('.pad-side').click();
    await press(page, '9');
    await expect(line(page, 1)).toHaveText('3.25');
    await page.keyboard.press('Enter');
    await focused(2);
    await page.keyboard.type('3/4');
    await expect(line(page, 2)).toHaveText('0.75');
    await page.keyboard.press('Enter');
    await focused(3);
    await page.keyboard.type('2^10');
    await expect(line(page, 3)).toHaveText('1,024');
    await page.keyboard.press('Enter');
    await focused(4);
    await page.keyboard.type('sin(30)');
    await expect(line(page, 4)).toHaveText('0.5');
    // The same lines as plain text
    await page.locator('[data-act=natural]').click();
    await expect(page.locator('#line-3')).toHaveValue('2^10');
    await expect(line(page, 1)).toHaveText('3.25');
  });
  test('nothing typed is lost when the screen is redrawn late, as on a slow phone', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { late: boolean };
      const [later, frame] = [window.setTimeout.bind(window), window.requestAnimationFrame.bind(window)];
      window.requestAnimationFrame = (f) => (w.late ? later(() => f(performance.now()), 300) : frame(f));
      // 35 ms is what Preact waits for a frame before it runs effects
      window.setTimeout = ((f: () => void, ms?: number) => later(f, w.late && ms === 35 ? 300 : ms)) as typeof window.setTimeout;
    });
    await open(page, S);
    await expect(page.locator('math-field').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('[data-act=clear-all]').click();
    await expect(page.locator('#line-1')).toBeFocused();
    await page.evaluate(() => ((window as unknown as { late: boolean }).late = true));
    for (const [i, [typed, result]] of ([['1+2', '3'], ['3/4', '0.75'], ['2^10', '1,024'], ['sin(30)', '0.5']] as const).entries()) {
      if (i) await page.keyboard.press('Enter');
      await expect(page.locator(`#line-${i + 1}`)).toBeFocused();
      await page.keyboard.type(typed, { delay: 40 });
      await expect(line(page, i + 1)).toHaveText(result);
    }
  });
  test('works when the maths field cannot be loaded', async ({ page }) => {
    await page.route(/mathlive/, (r) => r.abort());
    await open(page, S);
    await page.locator('#line-1').fill('2+2');
    await expect(line(page, 1)).toHaveText('4');
  });
  test('on a phone the keypad stays at the bottom, below the lines', async ({ page }) => {
    await plain(page);
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, S);
    for (let i = 0; i < 8; i++) await press(page, '1', 'enter');
    const pad = (await page.locator('.pad').boundingBox())!;
    expect(pad.y + pad.height).toBeLessThanOrEqual(781);
    const active = (await page.locator('.line:focus-within').boundingBox())!;
    expect(active.y + active.height).toBeLessThanOrEqual(pad.y + 1);
  });
});

test.describe('graph', () => {
  const G = '/graphing-calculator';
  const points = (page: Page) => page.locator('.graph-points');
  /** How many pixels have the colour of curve n. */
  const ink = (page: Page, rgb: [number, number, number]) => page.locator('canvas').evaluate((c: HTMLCanvasElement, [r, g, b]) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - r!) + Math.abs(d[i + 1]! - g!) + Math.abs(d[i + 2]! - b!) < 12) n++;
    return n;
  }, rgb);
  test('curves, roots, turning points and intersections', async ({ page }) => {
    await plain(page);
    await open(page, G);
    await expect(points(page)).toContainText('x = −1, x = 3');
    await expect(points(page)).toContainText('minimum (1; −4)');
    await expect.poll(() => ink(page, [194, 65, 12])).toBeGreaterThan(500);
    await page.locator('[data-act=add]').click();
    await page.locator('#curve-2').fill('x+1');
    await expect(points(page)).toContainText('(−1; 0), (4; 5)');
    await expect.poll(() => ink(page, [29, 78, 216])).toBeGreaterThan(500);
    await page.locator('[data-line="2"] .curve-toggle').click();
    await expect.poll(() => ink(page, [29, 78, 216])).toBe(0);
    await expect(points(page)).not.toContainText('(4; 5)');
    await page.reload();
    await expect(page.locator('#curve-2')).toHaveValue('x+1');
    await expect(page.locator('[data-line="2"] .curve-toggle')).toHaveAttribute('aria-pressed', 'false');
  });
  test('zoom, drag, keyboard and reset move the visible part', async ({ page, isMobile }) => {
    await plain(page);
    await open(page, G);
    const range = page.locator('.graph-points .field-hint');
    await expect(range).toContainText('from −10 to 10');
    await page.locator('[data-act=zoom-in]').click();
    await expect(range).toContainText('from −7 to 7');
    await page.locator('[data-act=home]').click();
    await expect(range).toContainText('from −10 to 10');
    const canvas = page.locator('canvas');
    await canvas.focus();
    await page.keyboard.press('ArrowRight');
    await expect(range).toContainText('from −8 to 12');
    await page.keyboard.press('0');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('.graph-readout')).toHaveText('y1: x = 0.2, y = −3.36');
    const b = (await canvas.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + 60);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 4, b.y + 60, { steps: 5 });
    await page.mouse.up();
    // A quarter of the width, to within a pixel
    await expect(range).toHaveText(/from −(5|4\.9\d*|5\.0\d*) to (15|14\.9\d*|15\.0\d*)\./);
    if (isMobile) return;
    await page.mouse.wheel(0, -200);
    await expect(range).not.toHaveText(/to (15|14\.9\d*|15\.0\d*)\./);
  });
  test('two fingers zoom the picture', async ({ page }) => {
    await plain(page);
    await open(page, G);
    await page.locator('canvas').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const at = (id: number, type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: r.left + r.width * x, clientY: r.top + 100, bubbles: true }));
      (el as HTMLCanvasElement).setPointerCapture = () => {};
      at(1, 'pointerdown', 0.4);
      at(2, 'pointerdown', 0.6);
      at(1, 'pointermove', 0.3);
      at(2, 'pointermove', 0.7);
      at(1, 'pointerup', 0.3);
      at(2, 'pointerup', 0.7);
    });
    const text = await page.locator('.graph-points .field-hint').innerText();
    await expect.poll(async () => {
      const m = /from (−?\d+(?:\.\d+)?) to (−?\d+(?:\.\d+)?)/.exec(await page.locator('.graph-points .field-hint').innerText().catch(() => text))!;
      return Number(m[2]!.replace('−', '-')) - Number(m[1]!.replace('−', '-'));
    }).toBeLessThan(13);
  });
  test('table of values, degrees and gaps', async ({ page }) => {
    await plain(page);
    await open(page, G);
    await page.locator('#curve-1').fill('1÷x');
    await page.locator('#table-from').fill('-0.2');
    await page.locator('#table-step').fill('0.1');
    const cells = page.locator('.graph-values tbody tr');
    await expect(cells).toHaveCount(11);
    await expect(cells.nth(2)).toContainText('undefined');
    await expect(cells.nth(3)).toHaveText('0.110');
    await page.locator('#curve-1').fill('sin(x)');
    await page.locator('#table-from').fill('0');
    await page.locator('#table-step').fill('90');
    await page.locator('[data-mode=deg]').click();
    await expect(cells.nth(1)).toHaveText('901');
    await expect(cells.nth(2)).toHaveText('1800');
  });
  test('ten functions at most, a message for one that cannot be read, share and PNG', async ({ page, context, browserName }) => {
    await plain(page);
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, G);
    for (let i = 2; i <= 10; i++) {
      await page.locator('[data-act=add]').click();
      await page.locator(`#curve-${i}`).fill(`x+${i}`);
    }
    await expect(page.locator('[data-act=add]')).toBeDisabled();
    await page.locator('#curve-10').fill('alert(1)');
    await expect(page.locator('[data-line="10"] .field-error')).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=image]').click()]);
    const png = readFileSync(await file.path());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1600);
    if (browserName !== 'chromium') return;
    await page.locator('[data-act=zoom-in]').click();
    await page.locator('[data-act=share]').click();
    await expect(page.locator('.result-message')).toHaveText('Link copied');
    const url = await page.evaluate(() => navigator.clipboard.readText());
    const other = await context.newPage();
    await other.addInitScript(() => localStorage.clear());
    await open(other, new URL(url).pathname + new URL(url).hash);
    await expect(other.locator('.line')).toHaveCount(10);
    await expect(other.locator('.graph-points .field-hint')).toContainText('from −7 to 7');
  });
  test('embedded without storage', async ({ page }) => {
    await page.goto('/embed/en/graphing');
    await expect(page.locator('canvas[data-painted]')).toBeVisible();
    await page.locator('#curve-1').fill('x−2');
    await expect(page.locator('.graph-points')).toContainText('x = 2');
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });
});

test('settings still reach every new part', async ({ page }) => {
  await plain(page);
  await open(page, '/scientific-calculator');
  await page.locator('#line-1').fill('1÷8');
  await panel(page, 'settings');
  await setting(page, 'format', 'comma');
  await page.keyboard.press('Escape');
  await expect(line(page, 1)).toHaveText('0,125');
  expect(await stored(page, 'wp.notebook')).toMatchObject({ lines: ['1÷8', 'ans÷2'] });
});

test.describe('layout on a phone', () => {
  const box = async (page: Page, s: string) => (await page.locator(s).first().boundingBox())!;
  for (const [lang, width] of [['en', 390], ['es', 390], ['ru', 390], ['pt', 390], ['uz', 390], ['en', 360]] as const)
    test(`mode buttons are equal cells and the home filter is one row: ${lang} ${width}`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 800 });
      const list = (await (await request.get(`/calculators.${lang}.json`)).json()) as { id: string; url: string }[];
      for (const [id, rows] of [['percentage', [3, 2]], ['triangle', [2, 2]], ['time-duration', [3]], ['discount', [3]]] as const) {
        await page.goto(list.find((c) => c.id === id)!.url);
        const cells = await page.locator('.tabs .tab').evaluateAll((all) => all.map((e) => ((r) => [Math.round(r.top), Math.round(r.width)])(e.getBoundingClientRect())));
        const tops = [...new Set(cells.map((c) => c[0]))];
        expect(tops.map((t) => cells.filter((c) => c[0] === t).length), id).toEqual(rows);
        for (const t of tops) expect(Math.max(...cells.filter((c) => c[0] === t).map((c) => c[1]!)) - Math.min(...cells.filter((c) => c[0] === t).map((c) => c[1]!)), id).toBeLessThanOrEqual(2);
      }
      await page.goto(lang === 'en' ? '/' : `/${lang}/`);
      expect(new Set(await page.locator('[data-filter]').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().top)))).size, 'home').toBe(1);
    });
  test('the home filter is one row in every theme and language', async ({ browser }) => {
    test.setTimeout(60_000);
    const wrapped = (await Promise.all(THEME_IDS.map(async (theme) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
      await page.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify({ theme }));
      const out: string[] = [];
      for (const url of ['/', '/es/', '/pt/', '/ru/', '/uz/']) {
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        const rows = await page.locator('[data-filter]').evaluateAll((all) => new Set(all.map((e) => Math.round(e.getBoundingClientRect().top))).size);
        const cut = await page.locator('[data-filter]').evaluateAll((all) => all.some((e) => e.scrollWidth > e.clientWidth + 1));
        if (rows > 1 || cut) out.push(`${theme} ${url} ${rows}${cut ? ' cut' : ''}`);
      }
      await page.close();
      return out;
    }))).flat();
    expect(wrapped).toEqual([]);
  });
  test('order: units, fields, result, comparison, solution, related pages, explanation', async ({ page }) => {
    await open(page, '/loan-calculator');
    await expect(page.locator('[data-act=compare]')).toBeVisible();
    const y = [];
    for (const s of ['.fields', '.result', '[data-act=compare]', '.steps', '.related-below', '.how']) y.push((await box(page, s)).y);
    expect(y).toEqual([...y].sort((a, b) => a - b));
    await open(page, '/bmi-calculator');
    expect((await box(page, '.units')).y).toBeLessThan((await box(page, '.fields')).y);
    const cards = page.locator('.related-below li');
    await expect(cards).toHaveCount(4);
    for (const c of await cards.all()) await expect(c.locator('.card-tag')).toBeVisible();
    const sizes = await cards.evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().width)));
    expect(new Set(sizes).size).toBe(1);
    await expect(page.locator('.related[data-side]')).toBeHidden();
    await page.setViewportSize({ width: 1366, height: 800 });
    await expect(page.locator('.related-below')).toBeHidden();
    await expect(page.locator('.related[data-side]')).toBeVisible();
  });
  test('a table that is still too wide shows where it goes on', async ({ page }) => {
    await open(page, '/loan-calculator');
    await field(page, 'amount').fill('98765432100');
    const table = page.locator('.extra .table-wrap').first();
    await expect(table).toHaveAttribute('data-after');
    await expect(table).not.toHaveAttribute('data-before');
    expect(await table.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('inset');
    await table.evaluate((e) => (e.scrollLeft = 9999));
    await expect(table).toHaveAttribute('data-before');
    await expect(table).not.toHaveAttribute('data-after');
  });
});

test('financial advice is mentioned where large sums are decided, the currency note everywhere', async ({ page }) => {
  for (const [url, full] of [['/loan-calculator', true], ['/mortgage-calculator', true], ['/compound-interest-calculator', true], ['/savings-goal-calculator', true], ['/discount-calculator', false], ['/tip-calculator', false], ['/sales-tax-calculator', false], ['/margin-calculator', false], ['/salary-calculator', false]] as const) {
    await page.goto(url);
    const note = page.locator('.disclaimer');
    await expect(note, url).toContainText('Amounts are not converted.');
    if (full) await expect(note, url).toContainText('not financial advice');
    else await expect(note, url).toHaveText('The currency symbol is only a label. Amounts are not converted.');
  }
});

test('the unit converter swaps the units and keeps the number', async ({ page }) => {
  await open(page, '/unit-converter');
  await field(page, 'value').fill('12.5');
  const [from, to] = [await field(page, 'lengthFrom').inputValue(), await field(page, 'lengthTo').inputValue()];
  await page.locator('[data-act=swap]').click();
  await expect(field(page, 'lengthFrom')).toHaveValue(to);
  await expect(field(page, 'lengthTo')).toHaveValue(from);
  await expect(field(page, 'value')).toHaveValue('12.5');
  await expect(value(page)).toHaveText('3.81');
});

test('a reached savings goal is said in words', async ({ page }) => {
  await open(page, '/savings-goal-calculator');
  await field(page, 'goal').fill('1000');
  await field(page, 'saved').fill('2000');
  await expect(value(page)).toHaveText('Goal already reached');
  await expect(page.locator('[data-out=surplus]')).toContainText('$1,000.00');
  await expect(page.locator('[data-out=balance]')).toBeVisible();
  await expect(page.locator('.reverse')).toHaveCount(0);
});

test('≈ stands before a rounded result only, and is not copied', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/basic-calculator');
  await field(page, 'expr').fill('2÷3');
  await expect(value(page)).toHaveText('≈0.666666667');
  if (browserName === 'chromium') {
    await page.locator('[data-act=copy]').click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('0.666666667');
  }
  await field(page, 'expr').fill('1÷8');
  await expect(value(page)).toHaveText('0.125');
});
