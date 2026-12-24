import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { LANGS } from '@wp/ui/languages.ts';

/**
 * Draws public/og/<lang>.png, the picture that messengers show for a link. Run after the title or a new language:
 * `pnpm build && node tests/serve.ts 4390 dist` in one window, `node tests/social.ts` in another.
 */
const base = `http://127.0.0.1:${process.env.PORT ?? 4390}`;
mkdirSync('public/og', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const icon = readFileSync('public/icon.svg', 'utf8');
for (const lang of LANGS) {
  const { home } = JSON.parse(readFileSync(`src/content/${lang}.json`, 'utf8')) as { home: { title: string; h1: string } };
  // The page gives the picture its fonts and colours
  await page.goto(`${base}${lang === 'en' ? '/' : `/${lang}/`}`);
  const names = await page.locator('#cards .card-name').allInnerTexts();
  await page.evaluate(({ icon, title, h1, names }) => {
    const [brand, what] = title.split(': ') as [string, string];
    document.body.innerHTML = `<div class="og"><div class="og-top"><span class="og-icon">${icon}</span><b></b></div><h1></h1><p></p><ul></ul></div>`;
    document.querySelector('.og b')!.textContent = brand;
    document.querySelector('.og h1')!.textContent = h1;
    document.querySelector('.og p')!.textContent = what;
    for (const n of names.slice(0, 7)) document.querySelector('.og ul')!.append(Object.assign(document.createElement('li'), { textContent: n }));
    const css = document.createElement('style');
    css.textContent = `html,body{margin:0;background:#ffd644!important;height:630px;overflow:hidden}
      .og{box-sizing:border-box;width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column;color:#1a1a17;font-family:var(--font)}
      .og-top{display:flex;align-items:center;gap:20px;font-size:40px;letter-spacing:-.02em}.og-icon svg{width:72px;height:72px;display:block}
      .og h1{margin:52px 0 0;font-size:84px;line-height:1.04;letter-spacing:-.035em;max-width:1040px;font-weight:800;hyphens:none}
      .og p{margin:22px 0 0;font-size:36px;font-weight:600}
      .og ul{margin:auto 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:12px;height:64px;overflow:hidden}
      .og li{padding:0 24px;line-height:64px;border-radius:18px;background:#fff;font-size:27px;font-weight:650;white-space:nowrap}`;
    document.head.append(css);
  }, { icon, title: home.title, h1: home.h1, names });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `public/og/${lang}.png` });
}
await browser.close();
