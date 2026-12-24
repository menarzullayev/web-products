import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import { THEME_IDS } from '@wp/themes';

/**
 * Every calculator in every theme, light and dark: one full-page picture each, checked for overflow and contrast,
 * plus one contact sheet per theme and mode. `node tests/screens.ts [out] [lang]`, needs a build in dist.
 */
const [out = 'test-results/screens', lang = 'en'] = process.argv.slice(2);
const PORT = Number(process.env.PORT ?? 4330);
const WORKERS = 10;
const base = `http://127.0.0.1:${PORT}`;
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'sheets'), { recursive: true });
const server = spawn(process.execPath, ['tests/serve.ts', String(PORT), 'dist'], { stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 800));

/** Runs in the page: things that neither axe nor the page width shows. */
function defects(): string[] {
  const out: string[] = [];
  const range = document.createRange();
  // A number or word of a result must not be split over two lines
  for (const e of document.querySelectorAll('.result-value, .result-more dd, .result-caption'))
    for (const node of e.childNodes)
      for (const w of (node.textContent ?? '').matchAll(/[^ ]+/g)) {
        range.setStart(node, w.index);
        range.setEnd(node, w.index + w[0].length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top / 8))).size > 1) out.push(`split "${w[0]}" in ${e.className || e.tagName}`);
      }
  const pen = document.createElement('canvas').getContext('2d')!;
  for (const e of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.field-input, .unit, .sentence input')) {
    const css = getComputedStyle(e);
    pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const text = e instanceof HTMLSelectElement ? e.selectedOptions[0]!.text : e.type === 'text' ? e.value : '';
    // A native arrow stands outside the padding; our own one has its place inside it
    const room = e.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - (e instanceof HTMLSelectElement && css.appearance !== 'none' ? 16 : 0);
    if (pen.measureText(text).width > room + 1) out.push(`cut off "${text}" in ${e.name}`);
  }
  // axe skips one-character texts, so the keypad is measured here
  const light = (rgb: string) => {
    const [r, g, b] = rgb.match(/[\d.]+/g)!.map((v) => ((Number(v) / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  for (const e of document.querySelectorAll('.key')) {
    const { color, backgroundColor } = getComputedStyle(e);
    if (!/^rgb\(/.test(backgroundColor)) continue;
    const [hi, lo] = [light(color), light(backgroundColor)].sort((a, b) => b - a);
    if ((hi! + 0.05) / (lo! + 0.05) < 4.5) out.push(`key ${e.textContent} is hard to read`);
  }
  return out;
}

const problems: string[] = [];
const started = performance.now();
let done = 0;
const browser = await chromium.launch();
try {
  const list: { id: string; url: string }[] = await (await fetch(`${base}/calculators.${lang}.json`)).json();
  const jobs = THEME_IDS.flatMap((theme) => ['light', 'dark'].map((mode) => ({ theme, mode })));
  const total = jobs.length * list.length;
  const shoot = async (page: Page, theme: string, mode: string, c: { id: string; url: string }) => {
    await page.goto(base + c.url);
    await page.locator('.calc[data-ready]').waitFor();
    if (await page.locator('.extra').count()) await page.locator('.extra > *').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) problems.push(`${c.id} ${theme} ${mode}: ${wide}px too wide`);
    problems.push(...(await page.evaluate(defects)).map((d) => `${c.id} ${theme} ${mode}: ${d}`));
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    for (const v of violations) for (const n of v.nodes) problems.push(`${c.id} ${theme} ${mode}: contrast ${n.target} ${n.any[0]?.message}`);
    const file = join(out, `${c.id}-${theme}-${mode}.png`);
    await page.screenshot({ path: file, fullPage: true });
    if (++done % 60 === 0) {
      const s = (performance.now() - started) / 1000;
      console.log(`Progress: ${done}/${total} (${((done / total) * 100).toFixed(1)}%) elapsed ${s.toFixed(0)}s ETA ${((s / done) * (total - done)).toFixed(0)}s`);
    }
    return sharp(file).resize({ width: 200 }).extract({ left: 0, top: 0, width: 200, height: 460 }).toBuffer();
  };
  const run = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { theme, mode } = job;
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await context.addInitScript((s) => localStorage.setItem('wp.settings', s), JSON.stringify({ theme, mode }));
      const page = await context.newPage();
      const thumbs: Buffer[] = [];
      for (const c of list) thumbs.push(await shoot(page, theme, mode, c));
      await sharp({ create: { width: 10 * 206, height: Math.ceil(list.length / 10) * 466, channels: 3, background: '#777777' } })
        .composite(thumbs.map((input, i) => ({ input, left: (i % 10) * 206, top: Math.floor(i / 10) * 466 })))
        .png()
        .toFile(join(out, 'sheets', `${theme}-${mode}.png`));
      await context.close();
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, run));
  if (done !== total) problems.push(`only ${done} of ${total} pictures`);
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(join(out, 'problems.txt'), problems.join('\n'));
console.log(`${done} pictures in ${out}, ${problems.length} problems`);
if (problems.length) {
  console.log(problems.slice(0, 40).join('\n'));
  process.exitCode = 1;
}
