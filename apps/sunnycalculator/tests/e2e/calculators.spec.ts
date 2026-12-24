import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';

const LANGS = ['en', 'es', 'ru', 'pt', 'uz'];
const index = async (request: import('@playwright/test').APIRequestContext, lang: string): Promise<{ id: string; url: string }[]> => (await request.get(`/calculators.${lang}.json`)).json();
const ids = readdirSync(new URL('../../src/content/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

/** Every calculator is used once per language: change an input, read a different result, no error on the page. */
for (const lang of LANGS)
  for (const id of ids)
    test(`${id} ${lang}`, async ({ page, request }) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      const { url } = (await index(request, lang)).find((c) => c.id === id)!;
      await page.goto(url);
      const calc = page.locator('.calc[data-ready]');
      await expect(calc).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      if (id === 'scientific' || id === 'graphing') {
        const [input, output] = id === 'scientific' ? [calc.locator('#line-1'), calc.locator('.line-result').first()] : [calc.locator('#curve-1'), calc.locator('.graph-points')];
        const start = await output.innerText();
        await expect(input).toBeVisible();
        // Natural entry is on by default; plain text is the other way in
        await expect(calc.locator('math-field').first()).toBeVisible({ timeout: 15_000 });
        await calc.locator('[data-act=natural]').click();
        await expect(calc.locator('math-field')).toHaveCount(0);
        await input.fill(id === 'scientific' ? '7×8+1' : 'x−4');
        await expect(output).not.toHaveText(start);
        await expect(output).toContainText(id === 'scientific' ? '57' : 'x = 4');
        await expect(page.locator('body')).not.toContainText(/⟦|NaN|\[object/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        return expect(problems).toEqual([]);
      }
      const value = calc.locator('.result-value');
      const before = await value.innerText();
      const field = calc.locator('.field:not([data-kind=text])').filter({ has: page.locator('input, textarea') }).first();
      const input = field.locator('input, textarea').first();
      const kind = await field.getAttribute('data-kind');
      const next: Record<string, string> = { date: '1987-03-09', time: '07:25', list: '3; 8; 19; 44', expr: '7×8+1' };
      const now = Number((await input.inputValue()).replace(',', '.'));
      const typed = next[kind!] ?? String(now > 100 ? Math.round(now * 1.1) : now + 1).replace('.', lang === 'en' ? '.' : ',');
      await input.fill(typed);
      await expect(value).not.toHaveText(before);
      await expect(page.locator('body')).not.toContainText('⟦');
      await expect(page.locator('body')).not.toContainText(/\{\w+\}|NaN|undefined%|\[object/);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide, 'horizontal overflow').toBeLessThanOrEqual(0);
      expect(problems).toEqual([]);
    });
