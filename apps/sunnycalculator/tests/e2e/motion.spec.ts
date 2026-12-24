import { expect, test, type Page } from '@playwright/test';
import { field, open, panel, setting, value } from './helpers.ts';

const LOAN = '/loan-calculator';
const slider = (page: Page, id: string) => page.locator(`.calc-main .slide[data-slide=${id}]`);
/** What a hand does with a slider: the value changes and the page is told. */
const slide = (page: Page, id: string, to: number) =>
  slider(page, id).evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, to);
/** Every value the page shows, frame by frame, for a while after a change. Sent as text: the page's policy forbids eval. */
const frames = (page: Page, change: () => unknown, read: () => unknown, ms: number) =>
  page.evaluate<string[]>(`new Promise((done) => {
    const seen = [];
    const start = performance.now();
    (${change})();
    const look = () => {
      seen.push(String((${read})()));
      if (performance.now() - start < ${ms}) requestAnimationFrame(look);
      else done(seen);
    };
    requestAnimationFrame(look);
  })`);
const typeAmount = () => {
  const i = document.querySelector<HTMLInputElement>('[name=amount]')!;
  i.value = '31000';
  i.dispatchEvent(new Event('input', { bubbles: true }));
};
const typeRate = () => {
  const i = document.querySelector<HTMLInputElement>('[name=rate]')!;
  i.value = '29';
  i.dispatchEvent(new Event('input', { bubbles: true }));
};
const chartLine = () => document.querySelector('.chart path')!.getAttribute('d');
/** Movement starts after the page works, so a test waits for it. */
const ready = async (page: Page, url: string) => {
  await open(page, url);
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/motion\./.test(r.name)));
  await page.waitForTimeout(100);
};

test.describe('rolling digits', () => {
  test('the figure itself is final at once, and the rolling copy is gone within 300 ms', async ({ page }) => {
    await ready(page, LOAN);
    // The length comes from the animation itself, so a slow machine measures the same
    await page.evaluate(() => {
      const w = window as unknown as { lengths: number[] };
      w.lengths = [];
      new MutationObserver((list) => {
        for (const n of list.flatMap((m) => [...m.addedNodes]))
          if (n instanceof HTMLElement && n.matches('.roll')) w.lengths.push(...n.getAnimations({ subtree: true }).map((a) => Number(a.effect!.getComputedTiming().endTime)));
      }).observe(document.body, { childList: true });
    });
    const seen = await frames(page, typeAmount, () => document.querySelector('.result-value')!.textContent, 700);
    expect(new Set(seen.filter((v) => v !== '$400.76'))).toEqual(new Set(['$621.18']));
    const lengths = await page.evaluate(() => (window as unknown as { lengths: number[] }).lengths);
    expect(lengths.length).toBeGreaterThan(4);
    expect(Math.max(...lengths)).toBeLessThan(300);
    await expect(page.locator('.roll, [data-rolling]')).toHaveCount(0);
  });
  test('a new keystroke takes over at once, and the copy is hidden from screen readers', async ({ page }) => {
    await ready(page, LOAN);
    const state = await page.evaluate(async () => {
      const input = document.querySelector<HTMLInputElement>('[name=amount]')!;
      const out: { value: string; copies: number; hidden: boolean }[] = [];
      for (const v of ['3', '31', '310', '3100']) {
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 130));
        const copies = [...document.querySelectorAll('.roll')];
        const main = document.querySelector('.result-value')!;
        out.push({ value: main.textContent!, copies: copies.length, hidden: copies.every((c) => c.getAttribute('aria-hidden') === 'true' && !main.closest('.result')!.contains(c)) });
      }
      return out;
    });
    expect(state.map((s) => s.value)).toEqual(['$0.06', '$0.62', '$6.21', '$62.12']);
    // One copy at most for each of the five figures
    for (const s of state) expect(s.copies).toBeLessThanOrEqual(5);
    expect(state.every((s) => s.hidden)).toBe(true);
    await expect(page.locator('.roll')).toHaveCount(0);
  });
});

test('under a dragged slider the figure shown is always the current one', async ({ page }) => {
  await ready(page, LOAN);
  const copies = await page.evaluate(async () => {
    const el = document.querySelector<HTMLInputElement>('.slide[data-slide=amount]')!;
    const out: number[] = [];
    // A clock of its own: 16 ms between two changes, however slow the machine is
    let clock = performance.now();
    performance.now = () => clock;
    for (let v = 21000; v <= 40000; v += 1000) {
      clock += 16;
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(r));
      out.push(document.querySelectorAll('.roll').length);
    }
    return out;
  });
  expect(copies.slice(4)).toEqual(copies.slice(4).map(() => 0));
  await expect(value(page)).toHaveText('$801.52');
});

test('charts follow the values and end on them', async ({ page }) => {
  await ready(page, LOAN);
  await expect(page.locator('.chart')).toBeVisible();
  const seen = await frames(page, typeRate, chartLine, 900);
  // The old line, the new one, and at least one between them even at ten frames a second
  expect(new Set(seen).size).toBeGreaterThan(2);
  const end = seen.at(-1);
  await page.reload();
  await expect(field(page, 'rate')).toHaveValue(/./);
  await field(page, 'rate').fill('29');
  await expect(page.locator('.chart path').first()).toHaveAttribute('d', end!);
});

test.describe('the light behind the page', () => {
  for (const [hour, part] of [[4, 'night'], [5, 'morning'], [10, 'day'], [17, 'evening'], [21, 'night']] as const)
    test(`at ${hour}:00 it is ${part}, and the visitor's light or dark mode stays`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 5, 15, hour, 0, 5));
      await page.emulateMedia({ colorScheme: hour === 10 ? 'dark' : 'light' });
      await open(page, LOAN);
      await expect(page.locator('html')).toHaveAttribute('data-sun', part);
      await expect(page.locator('html')).toHaveAttribute('data-mode', hour === 10 ? 'dark' : 'light');
      await expect(page.locator('.sky')).toHaveCSS('pointer-events', 'none');
    });
  test('the sun of the logo dips once after a result', async ({ page }) => {
    await ready(page, LOAN);
    await page.evaluate(() => {
      const w = window as unknown as { dips: number };
      w.dips = 0;
      new MutationObserver(() => { if ('dip' in document.documentElement.dataset) w.dips++; }).observe(document.documentElement, { attributeFilter: ['data-dip'] });
    });
    await field(page, 'amount').fill('31000');
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (window as unknown as { dips: number }).dips)).toBe(1);
    await expect(page.locator('html')).not.toHaveAttribute('data-dip');
  });
  test('on arrival the logo is complete in under a second', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest('.brand')).length)).toBe(8);
    const ends = await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest('.brand')).map((a) => Number(a.effect!.getComputedTiming().endTime)));
    expect(Math.max(...ends)).toBeLessThan(1000);
  });
});

test('a pressed card and the calculator page are one shape, also when the stylesheet is late', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => {
    addEventListener('pagereveal', (e) => {
      const w = window as unknown as { seen: string };
      const vt = (e as unknown as { viewTransition: { ready: Promise<void> } | null }).viewTransition;
      w.seen = 'none';
      vt?.ready.then(() => (w.seen = document.getElementById('calculator')!.style.viewTransitionName), (x: Error) => (w.seen = x.message));
    });
  });
  await open(page, '/');
  const able = await page.evaluate(() => 'onpagereveal' in window);
  await page.route(/Layout\.[\w-]+\.css/, async (r) => {
    await new Promise((f) => setTimeout(f, 300));
    await r.continue();
  });
  const card = page.locator('#cards a[href="/percentage-calculator"]');
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(page).toHaveURL(/percentage-calculator$/);
  await expect(value(page)).toBeVisible();
  if (able) await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string }).seen)).toBe('card');
  expect(problems).toEqual([]);
  // The name is only lent for the transition, and the page works during it
  await page.locator('#calculator input.field-input').first().fill('50');
  await expect.poll(() => page.locator('#calculator').evaluate((e) => e.style.viewTransitionName)).toBe('');
});

test.describe('sliders', () => {
  const ALL: Record<string, [url: string, ids: string[]]> = {
    loan: ['/loan-calculator', ['amount', 'rate', 'years']],
    mortgage: ['/mortgage-calculator', ['price', 'down', 'rate', 'years']],
    compound: ['/compound-interest-calculator', ['principal', 'rate', 'years', 'monthly']],
    savings: ['/savings-goal-calculator', ['goal', 'saved', 'rate', 'years']],
    tip: ['/tip-calculator', ['bill', 'tip', 'people']],
    discount: ['/discount-calculator', ['price', 'percent']],
    bmi: ['/bmi-calculator', ['weight', 'age']],
    margin: ['/margin-calculator', ['cost', 'price']],
  };
  for (const [name, [url, ids]] of Object.entries(ALL))
    test(`${name}: each slider sets its field and the result`, async ({ page }) => {
      await open(page, url);
      for (const id of ids) {
        await expect(slider(page, id)).toHaveAttribute('aria-hidden', 'true');
        const before = await page.locator('.result').innerText();
        const to = await slider(page, id).evaluate((e: HTMLInputElement) => {
          const [min, max, step] = [+e.min, +e.max, +e.step];
          return +(min + Math.round(((max - min) * 0.7) / step) * step).toFixed(4);
        });
        await slide(page, id, to);
        await expect(field(page, id)).toHaveValue(String(to));
        // The index of an adult does not depend on age
        if (id !== 'age') await expect.poll(() => page.locator('.result').innerText(), id).not.toBe(before);
      }
      await expect(page.locator('.result')).toHaveAttribute('data-state', 'ok');
    });
  test('a typed value outside the range stays as typed', async ({ page }) => {
    await open(page, LOAN);
    await field(page, 'amount').fill('2500000');
    await expect(value(page)).toHaveText('$50,094.87');
    await expect(field(page, 'amount')).toHaveValue('2500000');
    await expect(slider(page, 'amount')).toHaveValue('60000');
  });
  test('feet and inches, other units and other currencies', async ({ page }) => {
    await open(page, '/bmi-calculator');
    await page.locator('[data-units=imperial]').click();
    await slide(page, 'height', 74);
    await expect(field(page, 'height')).toHaveValue('6');
    await expect(field(page, 'height_in')).toHaveValue('2');
    await open(page, '/ru/kreditnyj-kalkulyator');
    await slide(page, 'rate', 12.5);
    await expect(field(page, 'rate')).toHaveValue('12,5');
    expect(+(await slider(page, 'amount').getAttribute('max'))!).toBeGreaterThan(1_000_000);
    await field(page, 'years_u').selectOption('mo');
    await expect(slider(page, 'years')).toHaveAttribute('max', '120');
    await slide(page, 'years', 13);
    await expect(field(page, 'years')).toHaveValue('13');
  });
  test('the keyboard goes from field to field as before', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Tab moves by the system setting in WebKit');
    await open(page, LOAN);
    await field(page, 'amount').focus();
    await page.keyboard.press('Tab');
    await expect(field(page, 'rate')).toBeFocused();
  });
});

test('on arrival the cards of a wide screen are in place within half a second, and nothing moves for ever', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const plan = await page.evaluate(() => {
    const all = document.getAnimations().map((a) => ({ on: ((a.effect as KeyframeEffect).target as Element).closest('#cards > li, h1, .lede, .calc') , end: Number(a.effect!.getComputedTiming().endTime) }));
    return { cards: Math.max(...all.filter((a) => a.on?.matches('li') ).map((a) => a.end).filter((e) => e < 900)), text: all.filter((a) => a.on?.matches('h1, .lede, .calc')).length, endless: all.filter((a) => a.end === Infinity).length };
  });
  expect(plan.cards).toBeLessThanOrEqual(520);
  expect(plan.text).toBe(0);
  expect(plan.endless).toBe(0);
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.locator('#cards a').first().click();
  await expect(page.locator('html')).not.toHaveAttribute('data-arrive');
});

for (const how of ['the site setting', 'the system setting'])
  test(`${how} switches all of it off`, async ({ page }) => {
    if (how === 'the system setting') await page.emulateMedia({ reducedMotion: 'reduce' });
    else {
      await open(page, LOAN);
      await panel(page, 'settings');
      await setting(page, 'motion', 'on');
    }
    await ready(page, LOAN);
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    const seen = await frames(page, typeAmount, () => document.querySelectorAll('.roll').length + document.getAnimations().length, 400);
    expect(new Set(seen)).toEqual(new Set(['0']));
    const charts = await frames(page, typeRate, chartLine, 400);
    expect(new Set(charts).size).toBeLessThanOrEqual(2);
    await page.waitForTimeout(500);
    await expect(page.locator('html')).not.toHaveAttribute('data-dip');
  });

test('keys go down under the finger and with a real keyboard', async ({ page }) => {
  await ready(page, '/');
  const key = page.locator('.key[data-key="7"]');
  await key.hover();
  await page.mouse.down();
  await expect.poll(() => key.evaluate((e) => getComputedStyle(e).translate)).not.toBe('none');
  await page.mouse.up();
  const down = await page.evaluate(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true }));
    return document.querySelector('.key[data-key="7"]')!.hasAttribute('data-down');
  });
  expect(down).toBe(true);
  await expect(page.locator('.key[data-down]')).toHaveCount(0);
});

test('an embedded calculator gets digits and keys, but no light, sliders or arrival', async ({ page }) => {
  await page.goto('/embed/en/loan');
  await expect(page.locator('.calc[data-ready]')).toBeVisible();
  await page.waitForTimeout(300);
  for (const part of ['.sky', '.slide', '.brand']) await expect(page.locator(part)).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-arrive');
  const seen = await frames(page, typeAmount, () => document.querySelectorAll('.roll').length, 200);
  expect(seen.some((n) => +n > 0)).toBe(true);
});
