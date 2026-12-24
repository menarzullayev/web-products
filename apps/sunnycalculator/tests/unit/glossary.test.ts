import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Term { en: string; term: string; also?: string[]; banned?: string[]; source?: string }
const src = new URL('../../src/', import.meta.url);
const ui = new URL('../../../../packages/ui/src/i18n/', import.meta.url);
const json = (u: URL) => JSON.parse(readFileSync(u, 'utf8'));
const ids = readdirSync(new URL('content/', src), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
/** All text a visitor reads, as [place, text]. Addresses and search words are not read. */
function texts(lang: string): [string, string][] {
  const out: [string, string][] = [];
  const walk = (v: unknown, at: string) => {
    if (typeof v === 'string') out.push([at, v]);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'slug' && k !== 'search') walk(x, `${at} ${k}`);
  };
  for (const id of ids) walk(json(new URL(`content/${id}/${lang}.json`, src)), id);
  walk(json(new URL(`content/${lang}.json`, src)), 'site');
  for (const f of ['', 'panel.', 'consent.']) walk(json(new URL(`${f}${lang}.json`, ui)), `ui ${f}`);
  return out;
}
const plain = (s: string) => s.toLowerCase().replace(/\{[^}]*\}/g, ' ');

/** Banned words of a glossary that a text uses. Longer correct terms that contain one ("mol-mulk soligʻi") are taken out first. */
export function wrongWords(text: string, terms: Term[]): string[] {
  const good = terms.flatMap((t) => [t.term, ...(t.also ?? [])]).map(plain).sort((a, b) => b.length - a.length);
  let s = ` ${plain(text)} `;
  const banned = terms.flatMap((t) => (t.banned ?? []).map(plain));
  for (const g of good) if (banned.some((b) => g !== b && g.includes(b))) s = s.replaceAll(g, ' ');
  return banned.filter((b) => new RegExp(`(?<![\\p{L}])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(s));
}

describe.each(['uz', 'ru', 'es', 'pt'])('glossary %s', (lang) => {
  const terms = json(new URL(`glossary/${lang}.json`, src)) as Term[];
  it('is complete and does not contradict itself', () => {
    expect(terms.length).toBeGreaterThanOrEqual(100);
    expect(terms.filter((t) => /^https:\/\//.test(t.source ?? '')).length).toBeGreaterThanOrEqual(90);
    for (const t of terms) {
      expect(t.en && t.term, JSON.stringify(t)).toBeTruthy();
      for (const b of t.banned ?? []) expect([t.term, ...(t.also ?? [])]).not.toContain(b);
    }
  });
  it('no page uses a banned term', () => {
    const wrong = texts(lang).flatMap(([at, s]) => wrongWords(s, terms).map((b) => `${at}: ${b}`));
    expect(wrong).toEqual([]);
  });
});

describe('Uzbek', () => {
  const terms = json(new URL('glossary/uz.json', src)) as Term[];
  it('the check finds typical mistakes', () => {
    for (const s of ['Integralllar jadvali', 'Oval qavslar', 'Birinchi darajali funksiyani toping', 'Yillik mulk soligʻi']) expect(wrongWords(s, terms), s).toHaveLength(1);
    for (const s of ['Mol-mulk soligʻi', 'Kvadrat qavslar', 'Boshlangʻich funksiya', 'Hosila']) expect(wrongWords(s, terms), s).toEqual([]);
  });
  it('one style of apostrophe: ʻ after o and g, ʼ elsewhere', () => {
    const wrong = texts('uz').filter(([, s]) => /['’‘`´]/.test(s) || /[^oOgG]ʻ/.test(s) || /(?<![oOgG])ʻ|(?<=\s)ʼ/.test(s) || /[оеасрухіʹ]/.test(s)).map(([at, s]) => `${at}: ${s.slice(0, 80)}`);
    expect(wrong).toEqual([]);
  });
});
