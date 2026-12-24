import { activeFields, D, defaultRaw, fill, fillNumbers, reformat, run, switchUnits, templateVars, type CalcDef, type Raw } from '@wp/calc';
import { DEFAULTS, LANGS, prefsFor, scaleOf, type Lang } from '@wp/ui/settings.ts';
import { translator } from '@wp/ui/calculator/text.ts';
import { CALCULATORS, LEGAL, type LegalId } from './manifest.ts';

export interface CalcContent {
  /** Last part of the address. */
  slug: string;
  /** Short name on cards. */
  name: string;
  tag: string;
  /** Other words people search with. */
  search: string[];
  title: string;
  description: string;
  h1: string;
  lede: string;
  labels: Record<string, string>;
  how: { text: string[]; /** English file only: formulas have no language. */ tex?: string[]; /** Formulas in the words of the field names, in every language, instead of `tex`. */ words?: string[] };
  /** Extra section for one language: how the subject comes up there. */
  local?: { h: string; text: string[] };
  example: { text: string[]; /** English file only: canonical inputs that differ from the defaults. */ values?: Record<string, string> };
  faq: { q: string; a: string }[];
}
/** Formula source and worked examples. The unit tests of packages/calc use the same file. */
export interface Checked {
  source: { name: string; url: string; checked: string };
  examples: { raw: Raw; expect: Record<string, string> }[];
}
export interface PageContent {
  home: { title: string; description: string; h1: string; lede: string };
  legal: Record<LegalId, { slug: string; title: string; description: string; h1: string; sections: { h: string; p: string[] }[] }>;
}

const calcs = import.meta.glob<CalcContent>('./content/*/*.json', { eager: true, import: 'default' });
const pages = import.meta.glob<PageContent>('./content/*.json', { eager: true, import: 'default' });
const checked = import.meta.glob<Checked>('../../../packages/calc/examples/*.json', { eager: true, import: 'default' });
const ui = import.meta.glob<Record<string, string>>('../../../packages/ui/src/i18n/??.json', { eager: true, import: 'default' });
const defs = import.meta.glob<CalcDef>('../../../packages/calc/src/calcs/*.ts', { eager: true, import: 'default' });

const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`Missing: ${what}`);
  return v;
};
export const uiText = (lang: Lang) => need(ui[`../../../packages/ui/src/i18n/${lang}.json`], `ui strings ${lang}`);
export const defOf = (id: string) => need(defs[`../../../packages/calc/src/calcs/${id}.ts`], `calculator ${id}`);
export const checkedOf = (id: string) => need(checked[`../../../packages/calc/examples/${id}.json`], `packages/calc/examples/${id}.json`);
export const pageContent = (lang: Lang) => need(pages[`./content/${lang}.json`], `content/${lang}.json`);
export const contentOf = (id: string, lang: Lang) => need(calcs[`./content/${id}/${lang}.json`], `content/${id}/${lang}.json`);

/** The build stops here when a file or a required text is missing. */
export function checkContent() {
  for (const { id } of CALCULATORS) {
    if (defOf(id).id !== id) throw new Error(`calcs/${id}.ts exports "${defOf(id).id}"`);
    for (const lang of LANGS) {
      const c = contentOf(id, lang);
      for (const k of ['slug', 'name', 'tag', 'title', 'description', 'h1', 'lede'] as const) if (!c[k]?.trim()) throw new Error(`Missing: ${id}/${lang} ${k}`);
      if (!c.how?.text.length || !c.example?.text.length || c.faq?.length < 3 || !c.search?.length) throw new Error(`Missing: ${id}/${lang} how, example, faq or search`);
    }
  }
  for (const lang of LANGS) for (const l of LEGAL) if (!pageContent(lang).legal[l].sections.length) throw new Error(`Missing: ${l} ${lang}`);
}

/** Fills numbers for the language; the worked example is computed, never typed. */
export function renderContent(id: string, lang: Lang, builtOn: string) {
  const def = defOf(id);
  const c = contentOf(id, lang);
  const en = contentOf(id, 'en');
  const prefs = prefsFor(lang, DEFAULTS);
  const moneyScale = scaleOf(prefs.currency);
  const nums = (s: string) => fillNumbers(s, prefs, moneyScale);
  const values = { ...en.example.values };
  for (const f of def.fields)
    if (f.kind === 'number' && f.money && values[f.id]) values[f.id] = D(values[f.id]!).times(moneyScale).toFixed();
  const raw = {
    ...defaultRaw(def, { ...prefs, moneyScale, todayIso: builtOn }),
    ...switchUnits(def, reformat(def, values, 'point', prefs.format), { ...prefs, units: 'metric' }, prefs.units),
  };
  const out = run(def, raw, prefs);
  if (!out.ok) throw new Error(`${id}: the worked example does not compute (${JSON.stringify(out)})`);
  const t = translator(c.labels, uiText(lang));
  const vars = templateVars(activeFields(def, raw), raw, out, prefs, t);
  const example = c.example.text.map((s) => nums(fill(s, vars)));
  const open = example.find((s) => /\{\w|⟦/.test(s));
  if (open) throw new Error(`${id}/${lang}: unknown name in the worked example: ${open}`);
  return {
    ...c,
    lede: nums(c.lede),
    description: nums(c.description),
    how: { text: c.how.text.map(nums), words: c.how.words, tex: en.how.tex ?? [] },
    local: c.local && { h: c.local.h, text: c.local.text.map(nums) },
    example,
    faq: c.faq.map(({ q, a }) => ({ q: nums(q), a: nums(a) })),
  };
}
