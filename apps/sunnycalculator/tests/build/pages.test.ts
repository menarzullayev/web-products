import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LANGS = ['en', 'es', 'ru', 'pt', 'uz'];
const SITE = 'https://sunnycalculator.pages.dev';
const read = (p: string, dir = 'dist') => readFileSync(join(dir, p), 'utf8');
const index = (lang: string): { id: string; url: string }[] => JSON.parse(read(`calculators.${lang}.json`));
const html = (url: string, dir = 'dist') => read(url.endsWith('/') ? `${url}index.html` : `${url}.html`, dir);
const all = (s: string, re: RegExp) => [...s.matchAll(re)].map((m) => m[1]!);
const reviewed: Record<string, string[]> = JSON.parse(readFileSync('src/reviewed.json', 'utf8'));
const isOpen = (id: string, lang: string) => lang === 'en' || reviewed[lang]!.includes(id);
const pages = LANGS.flatMap((lang) => index(lang).map((c) => ({ ...c, lang })));

it('builds 31 calculators in 5 languages', () => {
  expect(pages).toHaveLength(155);
  expect(new Set(pages.map((p) => p.url)).size).toBe(155);
});

describe.each(pages)('$url', ({ url, id, lang }) => {
  const s = html(url);
  it('has one title, description, H1 and its own canonical', () => {
    expect(all(s, /<title>([^<]+)<\/title>/g)).toHaveLength(1);
    expect(all(s, /<meta name="description" content="([^"]+)"/g)).toHaveLength(1);
    expect(all(s, /<h1[^>]*>([^<]+)<\/h1>/g)).toHaveLength(1);
    expect(all(s, /<link rel="canonical" href="([^"]+)"/g)).toEqual([SITE + url]);
    expect(s).toContain(`<html lang="${lang}"`);
    expect(s).not.toMatch(/⟦|\[\[\$?-?\d|>undefined<|NaN|\[object/);
  });
  it('contains the result, the example and the questions before any script runs', () => {
    // The notebook and the graph have an interface of their own
    if (id === 'scientific') expect(s).toMatch(/<button[^>]*class="line-result"[^>]*><span[^>]*>= <\/span><output>16[.,]5</);
    else if (id === 'graphing') expect(s).toMatch(/<canvas[^>]*aria-label="[^"]+"[^>]*>.*value="x\^2−2x−3"/s);
    else expect(s).toMatch(/<output class="result-value"[^>]*>[^<]+</);
    // Formula source, checked examples and citation
    expect(s).toMatch(/class="card trust".*<a href="https:\/\/[^"]+".*<time datetime="20\d\d-\d\d-\d\d">/s);
    expect(all(/class="card trust".*?<\/section>/s.exec(s)![0], /(<tr>)/g).length).toBeGreaterThanOrEqual(4);
    expect(/class="cite-text">([^<]+)</.exec(s)![1]).toContain(SITE + url);
    expect(all(s, /<details><summary>([^<]+)</g).length).toBeGreaterThanOrEqual(3);
    for (const [, json] of s.matchAll(/<script type="application\/(?:ld\+)?json"[^>]*>(.*?)<\/script>/gs)) JSON.parse(json!);
  });
  it('links exactly the reviewed versions with hreflang, and back', () => {
    const found = Object.fromEntries([...s.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1]!, m[2]!]));
    if (!isOpen(id, lang)) return expect(found).toEqual({});
    const open = LANGS.filter((l) => isOpen(id, l));
    const expected = Object.fromEntries(open.map((l) => [l, SITE + pages.find((p) => p.id === id && p.lang === l)!.url]));
    expect(found).toEqual(open.length > 1 ? { ...expected, 'x-default': expected.en } : {});
  });
});

it('titles and descriptions are never repeated inside a language', () => {
  for (const lang of LANGS)
    for (const re of [/<title>([^<]+)</, /<meta name="description" content="([^"]+)"/]) {
      const list = index(lang).map((c) => re.exec(html(c.url))![1]);
      expect(new Set(list).size).toBe(31);
    }
});

it('no title is used twice on the whole site', () => {
  const seen = new Map<string, string>();
  const twice: string[] = [];
  for (const f of (readdirSync('dist', { recursive: true }) as string[]).filter((x) => x.endsWith('.html') && !/^(embed|start)/.test(x))) {
    const title = /<title>([^<]+)</.exec(read(f))![1]!;
    if (seen.has(title)) twice.push(`${title}: ${seen.get(title)}, ${f}`);
    seen.set(title, f);
  }
  expect(twice).toEqual([]);
});

it('a link shows a picture of 1200 x 630 in the language of the page', () => {
  for (const lang of LANGS) {
    const s = html(lang === 'en' ? '/' : `/${lang}/`);
    expect(s).toContain(`<meta property="og:image" content="${SITE}/og/${lang}.png"`);
    expect(s).toContain('<meta name="twitter:card" content="summary_large_image"');
    const png = readFileSync(`dist/og/${lang}.png`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], lang).toEqual([1200, 630]);
    expect(png.length, lang).toBeLessThan(300_000);
  }
});

it('embed code points to a page that exists', () => {
  for (const p of pages) {
    const src = /data-src="([^"]+)"/.exec(html(p.url))![1]!;
    expect(src.startsWith(`${SITE}/embed/`), src).toBe(true);
    expect(existsSync(join('dist', `${src.slice(SITE.length)}.html`)), src).toBe(true);
  }
});

it('no other address of the site is left anywhere', () => {
  for (const f of (readdirSync('dist', { recursive: true }) as string[]).filter((x) => /\.(html|js|json|xml|txt|webmanifest)$/.test(x))) expect(read(f), f).not.toMatch(/workers\.dev/);
});

it('addresses of single deployments are never indexed', () => {
  expect(read('_headers', 'dist-full')).toContain('https://:version.sunnycalculator.pages.dev/*\n  X-Robots-Tag: noindex');
});

it('every internal link leads to a page', () => {
  const files = (readdirSync('dist', { recursive: true }) as string[]).filter((f) => f.endsWith('.html') && !f.startsWith('embed'));
  const broken = new Set<string>();
  for (const f of files)
    for (const href of all(read(f), /<a [^>]*href="(\/[^"#?]*)"/g)) if (!existsSync(join('dist', href.endsWith('/') ? `${href}index.html` : `${href}.html`))) broken.add(`${f} -> ${href}`);
  expect([...broken]).toEqual([]);
});

describe('verification and IndexNow', () => {
  const metas = (f: string, dir = 'dist-full') => all(read(f, dir), /<meta name="(google-site-verification|yandex-verification|msvalidate\.01|monetag)"/g);
  it('codes stand on the English home page only, and only when they are set', () => {
    expect(html('/', 'dist-full')).toContain('<meta name="google-site-verification" content="google-code"');
    expect(html('/', 'dist-full')).toContain('<meta name="yandex-verification" content="yandex-code"');
    expect(html('/', 'dist-full')).toContain('<meta name="monetag" content="monetag-code"');
    for (const f of (readdirSync('dist-full', { recursive: true }) as string[]).filter((x) => x.endsWith('.html'))) expect(metas(f), f).toHaveLength(f === 'index.html' ? 3 : 0);
    expect(metas('index.html', 'dist')).toEqual([]);
  });
  it('the key file holds its own name; every open page has a version', () => {
    expect(read('test-key-123.txt', 'dist-full')).toBe('test-key-123');
    const { versions } = JSON.parse(read('pages.json', 'dist-full')) as { versions: Record<string, string> };
    expect(Object.keys(versions).sort()).toEqual(all(read('sitemap.xml', 'dist-full'), /<loc>https:\/\/[^/]+([^<]*)</g).sort());
    expect(Object.keys(versions)).toHaveLength(175);
    expect(JSON.parse(read('pages.json')).versions).toEqual({});
  });
  it('an open build marks only embeds, start and foreign pages as noindex', () => {
    const headers = read('_headers', 'dist-full');
    const rules = headers.split('\n').reduce<{ path: string; noindex: boolean }[]>((r, l) => (/^\S/.test(l) ? [...r, { path: l, noindex: false }] : (/X-Robots-Tag: noindex/.test(l) && (r.at(-1)!.noindex = true), r)), []);
    expect(rules.filter((r) => r.noindex).map((r) => r.path).sort()).toEqual(['/ad/*', '/embed/*', '/start', 'https://:version.sunnycalculator.pages.dev/*']);
    for (const p of pages) expect(html(p.url, 'dist-full'), p.url).not.toContain('content="noindex"');
  });
});

describe('popunder', () => {
  it('has its own switch and is off without it', () => {
    const data = (dir: string) => /id="page-data"[^>]*>([^<]*)</.exec(html('/percentage-calculator', dir))![1]!;
    expect(data('dist')).not.toContain('popunder');
    expect(data('dist-full')).toContain('popunder');
    expect(readFileSync('.env.example', 'utf8')).toMatch(/^PUBLIC_POPUNDER=off$/m);
  });
});

describe('search engines', () => {
  it('nothing may be indexed while the site is closed', () => {
    for (const p of [...pages.map((x) => x.url), '/', '/uz/', '/privacy']) expect(html(p), p).toContain('<meta name="robots" content="noindex"');
    expect(read('_headers')).toContain('X-Robots-Tag: noindex');
    expect(read('robots.txt')).not.toContain('Disallow');
    expect(read('sitemap.xml')).not.toContain('<loc>');
  });
  it('after opening, only reviewed pages are indexed; embeds never', () => {
    for (const p of pages) {
      const closed = html(p.url, 'dist-full').includes('name="robots" content="noindex"');
      expect(closed, p.url).toBe(!isOpen(p.id, p.lang));
    }
    expect(html('/embed/en/percentage', 'dist-full')).toContain('noindex');
    const map = all(read('sitemap.xml', 'dist-full'), /<loc>([^<]+)</g);
    const open = (id: string) => LANGS.filter((l) => isOpen(id, l)).length;
    const expected = ['home', 'privacy', 'cookies', 'terms', ...index('en').map((c) => c.id)].reduce((n, id) => n + open(id), 0);
    expect(map).toHaveLength(expected);
  });
  it('ads.txt comes from the ad configuration', () => expect(read('ads.txt', 'dist-full')).toBe('ads.test, 1, DIRECT\n'));
});

describe('performance budget', () => {
  /** The page script, everything it imports, and the formula of this calculator. */
  const weight = (id: string, url: string) => {
    const seen = new Set<string>();
    const add = (name: string) => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const next of all(read(`_astro/${name}`), /(?:from|import)\s*"\.\/([^"]+)"/g)) add(next);
    };
    for (const src of all(html(url), /<script type="module" src="\/_astro\/([^"]+)"/g)) add(src);
    const own = readdirSync('dist/_astro').filter((f) => new RegExp(`^${id}\\.[\\w-]{8}\\.js$`).test(f));
    expect(own).toHaveLength(1);
    add(own[0]!);
    if (id === 'basic') add(readdirSync('dist/_astro').find((f) => f.startsWith('Keypad.'))!);
    if (id === 'scientific') add(readdirSync('dist/_astro').find((f) => f.startsWith('Notebook.'))!);
    if (id === 'graphing') add(readdirSync('dist/_astro').find((f) => f.startsWith('Graph.'))!);
    if (id === 'percentage') add(readdirSync('dist/_astro').find((f) => f.startsWith('Sentences.'))!);
    if (html(url).includes('class="slide"')) add(readdirSync('dist/_astro').find((f) => f.startsWith('Slider.'))!);
    if (id === 'gpa' || id === 'grade') add(readdirSync('dist/_astro').find((f) => f.startsWith('Rows.'))!);
    return [...seen].reduce((n, f) => n + gzipSync(read(`_astro/${f}`)).length, 0);
  };
  it('the maths field and its fonts are not part of the first offline download', () => {
    expect(read('sw.js')).not.toMatch(/mathlive/);
    for (const id of ['percentage', 'basic']) expect(html(index('en').find((c) => c.id === id)!.url)).not.toMatch(/mathlive/);
  });
  it('every field has a label and the right keyboard', () => {
    for (const p of pages) {
      const calc = /<div id="calculator">.*?<script type="application\/json" id="calculator-data"/s.exec(html(p.url))![0];
      const labels = new Set(all(calc, /<label[^>]* for="([^"]+)"/g));
      for (const [tag] of calc.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
        const id = / id="([^"]+)"/.exec(tag)?.[1];
        const inLabel = /class="unit"|aria-label=/.test(tag) ? /aria-label="[^"]+"/.test(tag) : !!id && labels.has(id);
        const wrapped = !id && !/aria-label=/.test(tag);
        expect(inLabel || wrapped, `${p.url}: ${tag}`).toBe(true);
      }
      for (const [, body] of calc.matchAll(/data-kind="number"[^>]*>(.*?)<\/div>/gs)) for (const [tag] of body!.matchAll(/<input\b[^>]*>/g)) expect(tag, p.url).toContain('inputmode="decimal"');
    }
  });
  it('calculator JavaScript is under 30 KB gzipped', () => {
    const sizes = index('en').map((c) => [c.id, weight(c.id, c.url)] as const).sort((a, b) => b[1] - a[1]);
    console.log(sizes.slice(0, 6).map(([id, n]) => `${id} ${(n / 1024).toFixed(1)} KB`).join(', '));
    for (const [id, n] of sizes) if (id !== 'scientific' && id !== 'graphing') expect(n, id).toBeLessThan(30 * 1024);
  });
});
