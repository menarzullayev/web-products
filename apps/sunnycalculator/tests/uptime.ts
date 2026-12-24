import { chromium, type Browser } from '@playwright/test';
import { LANGS } from '@wp/ui/languages.ts';

/** Opens the live site in every language and does one calculation. Fails only when a second try fails too. */
const base = (process.argv[2] ?? 'https://sunnycalculator.pages.dev').replace(/\/$/, '');
async function visit(browser: Browser, lang: string) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  try {
    const list = (await (await fetch(`${base}/calculators.${lang}.json`, { signal: AbortSignal.timeout(20_000) })).json()) as { id: string; url: string }[];
    await page.goto(base + list.find((c) => c.id === 'percentage')!.url, { timeout: 30_000 });
    await page.locator('.calc[data-ready]').waitFor({ timeout: 20_000 });
    await page.locator('[name=pct]').first().fill('25');
    await page.locator('[name=num]').first().fill('80');
    await page.locator('.result-value', { hasText: /^20$/ }).waitFor({ timeout: 5000 });
    return true;
  } catch (e) {
    console.log(`${lang}: ${(e as Error).message.split('\n')[0]}`);
    return false;
  } finally {
    await page.close();
  }
}
const browser = await chromium.launch();
const failing = async (langs: readonly string[]) => {
  const ok = await Promise.all(langs.map((l) => visit(browser, l)));
  return langs.filter((_, i) => !ok[i]);
};
let down = await failing(LANGS);
if (down.length) {
  console.log(`Second try in a minute: ${down.join(', ')}`);
  await new Promise((r) => setTimeout(r, 60_000));
  down = await failing(down);
}
await browser.close();
console.log(down.length ? `FAILED ${base}: ${down.join(', ')}` : `PASSED ${base}: ${LANGS.join(', ')}`);
process.exitCode = down.length ? 1 : 0;
