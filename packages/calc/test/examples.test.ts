import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Decimal, toIso, type CalcDef, type PlainDate, type Raw } from '../src/index.ts';
import { calc } from './helpers.ts';

const dir = new URL('../examples/', import.meta.url);
const ids = readdirSync(new URL('../src/calcs/', import.meta.url)).map((f) => f.replace('.ts', ''));

/** The same file is shown on the page as "checked examples", so what a visitor reads is what is tested here. */
describe('checked examples', () => {
  it('exist for every calculator', () => expect(readdirSync(dir).map((f) => f.replace('.json', '')).sort()).toEqual([...ids].sort()));
  for (const file of readdirSync(dir)) {
    const id = file.replace('.json', '');
    const data = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as { source: { name: string; url: string; checked: string }; examples: { raw: Raw; expect: Record<string, string> }[] };
    it(`${id}: source and at least three examples`, () => {
      expect(data.source.url).toMatch(/^https:\/\//);
      expect(data.source.name.length).toBeGreaterThan(8);
      expect(data.source.checked).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(data.examples.length).toBeGreaterThanOrEqual(3);
    });
    it.each(data.examples.map((e, i) => [`${id} ${i + 1}: ${JSON.stringify(e.raw)}`, e] as const))('%s', async (_, e) => {
      const def = ((await import(`../src/calcs/${id}.ts`)) as { default: CalcDef }).default;
      const r = calc(def, e.raw);
      for (const [key, want] of Object.entries(e.expect)) {
        const o = [r.main, ...(r.more ?? [])].find((x) => x.key === key);
        expect(o, `output ${key}`).toBeDefined();
        const v = o!.v as unknown;
        if (Decimal.isDecimal(v)) expect((v as Decimal).toDecimalPlaces(new Decimal(want).decimalPlaces()).toString(), key).toBe(new Decimal(want).toString());
        else expect(o!.kind === 'date' ? toIso(v as PlainDate) : v, key).toBe(want);
      }
    });
  }
});
