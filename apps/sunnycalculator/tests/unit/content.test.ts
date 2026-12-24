import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeFields, defaultRaw, fill, optionsOf, run, templateVars, type CalcDef, type Raw, type Result } from '@wp/calc';
import { DEFAULTS, LANGS, prefsFor, type Lang } from '@wp/ui/settings.ts';
import { translator } from '@wp/ui/calculator/text.ts';
import { contentOf, defOf, renderContent, uiText, type CalcContent } from '../../src/content.ts';
import { CALCULATORS } from '../../src/manifest.ts';

const TODAY = '2026-12-24';

/** Default inputs for every mode, and for every option of every list. */
function* states(def: CalcDef, lang: Lang): Generator<Raw> {
  const base = defaultRaw(def, { ...prefsFor(lang, DEFAULTS), todayIso: TODAY });
  for (const mode of def.modes ?? ['']) {
    const raw = def.modes ? { ...base, mode } : base;
    yield raw;
    for (const f of activeFields(def, raw)) if (f.kind === 'select') for (const o of optionsOf(f, raw)) yield { ...raw, [f.id]: o };
  }
}
function labelKeys(def: CalcDef, raw: Raw, r: Result | null): string[] {
  const keys = (def.modes ?? []).map((m) => `mode.${m}`);
  for (const f of activeFields(def, raw)) {
    if (f.kind !== 'rows') keys.push(`field.${f.label ?? f.id}`);
    for (const c of f.kind === 'rows' ? f.columns : [f]) {
      keys.push(`field.${c.label ?? c.id}`);
      if (c.kind === 'select') keys.push(...optionsOf(c, raw).map((o) => `opt.${c.optionLabel ?? c.id}.${o}`));
    }
  }
  if (!r) return keys;
  if (r.caption) keys.push(`cap.${r.caption}`);
  keys.push(...(r.more ?? []).map((o) => `out.${o.key}`), ...(r.notes ?? []).map((n) => `note.${typeof n === 'string' ? n : n.key}`), ...(r.parts ?? []).map((p) => `out.${p.key}`), ...(r.scale?.bands ?? []).map((b) => `band.${b.key}`));
  keys.push(...(def.sentences ?? []).map((m) => `say.${m}`));
  if (def.compare) keys.push(`out.${r.main.key}`);
  for (const o of [r.main, ...(r.more ?? [])]) if (o.kind === 'text') keys.push(`txt.${o.v}`);
  for (const s of r.steps ?? []) if (s.key) keys.push(`step.${s.key}`);
  keys.push(...(r.table?.cols ?? []).map((c) => `col.${c.key}`), ...(r.chart ? [`axis.${r.chart.xKey}`, ...r.chart.series.map((s) => `ser.${s.key}`)] : []));
  return keys;
}
it('formulas in words use the names of the fields', () => {
  for (const lang of LANGS) {
    const { how, labels } = contentOf('percentage', lang);
    const name = (id: string) => labels[`field.${id}`]!.replace(/ \([XY]\)$/, '');
    const uses = [['pct', 'num'], ['pct', 'part', 'whole'], ['whole', 'part', 'pct'], ['to', 'from']];
    how.words!.forEach((f, i) => uses[i]!.forEach((id) => expect(f, lang).toContain(name(id))));
  }
});
const texts = (c: CalcContent) => [...(c.local?.text ?? []), c.lede, c.description, ...c.how.text, ...c.example.text, ...c.faq.flatMap((f) => [f.q, f.a])];
const names = (s: string) => (s.match(/\{[\w.]+\}/g) ?? []).sort();
const numbers = (c: CalcContent) => texts({ ...c, local: undefined }).flatMap((s) => s.match(/\[\[[^\]]*\]\]/g) ?? []).sort();

for (const { id } of CALCULATORS)
  describe(id, () => {
    for (const lang of LANGS)
      describe(lang, () => {
        const load = () => [contentOf(id, lang), defOf(id)] as const;
        it('has every label the calculator shows', () => {
          const [c, def] = load();
          const ui = uiText(lang);
          const prefs = prefsFor(lang, DEFAULTS);
          const t = translator(c.labels, ui);
          const missing = new Set<string>();
          for (const raw of states(def, lang)) {
            const out = run(def, raw, prefs);
            for (const k of labelKeys(def, raw, out.ok ? out.result : null)) if (!c.labels[k]) missing.add(k);
            if (!out.ok) {
              for (const e of [...Object.values(out.errors), out.message ?? '']) if (e && !c.labels[`err.${e}`] && !ui[`err.${e}`]) missing.add(`err.${e}`);
              continue;
            }
            const vars = templateVars(activeFields(def, raw), raw, out, prefs, t);
            const lines = [out.result.caption ? fill(t(`cap.${out.result.caption}`), vars) : ''];
            for (const s of out.result.steps ?? []) lines.push(...[s.key ? t(`step.${s.key}`) : '', s.expr ?? ''].map((x) => fill(x, { ...vars, ...Object.fromEntries(Object.keys(s.vars ?? {}).map((k) => [k, 'x'])) })));
            for (const l of lines) if (/\{\w|⟦/.test(l)) missing.add(`unfilled: ${l}`);
          }
          // Keys that only appear for unusual inputs are found in the source
          const source = readFileSync(new URL(`../../../../packages/calc/src/calcs/${id}.ts`, import.meta.url), 'utf8');
          for (const [, k] of source.matchAll(/new CalcError\(\s*'(\w+)'/g)) if (!c.labels[`err.${k}`] && !ui[`err.${k}`]) missing.add(`err.${k}`);
          for (const [, k] of source.matchAll(/kind: 'text', v: '(\w+)'/g)) if (!c.labels[`txt.${k}`]) missing.add(`txt.${k}`);
          if (source.includes('percentNotes()')) for (const k of ['note.percentAdded', 'note.percentOff']) if (!c.labels[k]) missing.add(k);
          for (const [, list] of source.matchAll(/notes: (?:[^[\n]*)\[([^\]]*)\]/g)) for (const [, k] of list!.matchAll(/'(\w+)'/g)) if (!c.labels[`note.${k}`]) missing.add(`note.${k}`);
          expect([...missing]).toEqual([]);
        });
        it('has a complete page', () => {
          const [c] = load();
          expect(c.title.length, `title: ${c.title}`).toBeLessThanOrEqual(65);
          expect(c.description.length, 'description length').toBeGreaterThanOrEqual(80);
          expect(c.description.length, 'description length').toBeLessThanOrEqual(170);
          expect(c.name.length, 'name').toBeLessThanOrEqual(28);
          expect(c.tag.length, 'tag').toBeLessThanOrEqual(48);
          expect(c.faq.length).toBeGreaterThanOrEqual(3);
          expect(c.search.length, 'search words').toBeGreaterThanOrEqual(3);
          expect(new Set(c.search.map((s) => s.toLowerCase())).size, 'search words repeat').toBe(c.search.length);
          const page = renderContent(id, lang, TODAY);
          expect(texts({ ...page, example: { text: page.example } }).join('\n')).not.toMatch(/\[\[|⟦/);
          // Decimals and long numbers must be written as [[1234.5]] so that each language formats them
          for (const s of texts(c)) expect(s.replace(/\[\[[^\]]*\]\]|\{[^}]*\}|\b(1[5-9]|20)\d\d\b/g, '')).not.toMatch(/\d[.,]\d|\d{4}/);
        });
        if (lang === 'en') return;
        it('matches the English page', () => {
          const [c] = load();
          const en = contentOf(id, 'en');
          expect(Object.keys(c.labels).sort()).toEqual(Object.keys(en.labels).sort());
          for (const k of Object.keys(en.labels)) expect(names(c.labels[k]!), k).toEqual(names(en.labels[k]!));
          expect(c.example.text.map(names)).toEqual(en.example.text.map(names));
          expect([c.how.text.length, c.faq.length]).toEqual([en.how.text.length, en.faq.length]);
          expect(numbers(c)).toEqual(numbers(en));
          expect(c.how.tex, 'formulas belong to the English file').toBeUndefined();
          expect(c.how.words?.length).toBe(en.how.words?.length);
          // Signs and numbers of a formula in words are the same in every language
          const signs = (s: string) => s.replace(/^[^=]*=/, '').match(/[=÷×−|()]|\d+/g);
          expect(c.how.words?.map(signs)).toEqual(en.how.words?.map(signs));
          for (const s of texts(c)) if (s.length > 30) expect(texts(en)).not.toContain(s);
        });
      });
  });
