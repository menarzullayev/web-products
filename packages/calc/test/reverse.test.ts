import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeFields, changeUnit, D, defaultRaw, Decimal, rescaleExamples, run, solveFor, type CalcDef, type NumberField } from '../src/index.ts';

const dir = new URL('../src/calcs/', import.meta.url);
const defs = await Promise.all(readdirSync(dir).map(async (f) => ((await import(new URL(f, dir).href)) as { default: CalcDef }).default));
const opts = { format: 'point', units: 'metric' } as const;
const by = (id: string) => defs.find((d) => d.id === id)!;
const solvable = defs.filter((d) => d.solve);

function inputOf(def: CalcDef, extra: Record<string, string> = {}) {
  const out = run(def, { ...defaultRaw(def, { ...opts, todayIso: '2026-12-24' }), ...extra }, opts);
  if (!out.ok) throw new Error(`${def.id}: ${JSON.stringify(out)}`);
  return out;
}
/** Every mode and shape in which some field can be found. */
function* cases(def: CalcDef) {
  const shape = def.fields.find((f) => f.kind === 'select' && f.id === 'shape');
  const shapes = shape?.kind === 'select' ? (shape.options as string[]) : [''];
  for (const mode of def.modes ?? [''])
    for (const s of shapes) {
      const extra = { ...(mode && { mode }), ...(s && { shape: s }) };
      const raw = { ...defaultRaw(def, { ...opts, todayIso: '2026-12-24' }), ...extra };
      const ids = activeFields(def, raw).map((f) => f.id);
      for (const id of def.solve!(mode)) if (ids.includes(id)) yield { extra, id };
    }
}

describe('reverse solving', () => {
  it('covers the promised calculators', () => {
    expect(solvable.map((d) => d.id).sort()).toEqual(['area', 'compound-interest', 'discount', 'fuel-cost', 'loan', 'margin', 'mortgage', 'percentage', 'sales-tax', 'savings-goal', 'tip', 'volume']);
  });
  for (const def of solvable)
    for (const { extra, id } of cases(def))
      it(`${def.id} ${Object.values(extra).join(' ')} ${id}: the typed value comes back from its own result`, () => {
        const { input, result } = inputOf(def, extra);
        const target = def.quick ? def.quick(input) : (result.main.v as Decimal);
        const money = result.main.kind === 'money';
        const s = solveFor(def, input, id, money ? target.toDecimalPlaces(2) : target, 'metric');
        expect(s).not.toBeNull();
        expect(s!.exact).toBe(true);
        // Putting the answer back gives the wanted result
        const again = def.quick ? def.quick({ ...input, [id]: s!.value }) : (def.compute({ ...input, [id]: s!.value }, { units: 'metric' }).main.v as Decimal);
        expect(again.minus(target).abs().lte(money ? 0.01 : target.abs().times('1e-9').plus('1e-9'))).toBe(true);
      });
  it('finds the well-known answers', () => {
    // Published: 100000 at 6% over 30 years costs 599.55 a month
    const loan = inputOf(by('loan'), { amount: '50000', rate: '6', years: '30' }).input;
    expect(solveFor(by('loan'), loan, 'amount', D('599.55'), 'metric')!.value.minus(100000).abs().lt(1)).toBe(true);
    // 25% off is 60: the price was 80
    const sale = inputOf(by('discount'), { price: '100', percent: '25' }).input;
    expect(solveFor(by('discount'), sale, 'price', D(60), 'metric')!.value.toString()).toBe('80');
  });
  it('rounds a period up to whole months and says what that gives', () => {
    const { input } = inputOf(by('loan'));
    const s = solveFor(by('loan'), input, 'years', D(700), 'metric')!;
    expect(s.value.times(12).toDecimalPlaces(9).isInteger()).toBe(true);
    expect(s.exact).toBe(false);
    expect(s.achieved.lte(700)).toBe(true);
  });
  it('has no answer for an impossible target', () => {
    const { input } = inputOf(by('loan'));
    // Less than the amount divided by the months, even at 0%
    expect(solveFor(by('loan'), input, 'rate', D(1), 'metric')).toBeNull();
    const sale = inputOf(by('discount')).input;
    expect(solveFor(by('discount'), sale, 'percent', D(-5), 'metric')).toBeNull();
  });
  it('is fast enough to answer while typing', () => {
    const { input } = inputOf(by('mortgage'));
    const t = performance.now();
    solveFor(by('mortgage'), input, 'rate', D(1400), 'metric');
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe('unit of one field', () => {
  const raw = (def: CalcDef) => defaultRaw(def, { ...opts, todayIso: '2026-12-24' });
  for (const def of defs)
    for (const f of def.fields.filter((x): x is NumberField => x.kind === 'number' && !!x.choices))
      it(`${def.id} ${f.id}: every unit keeps the value, and going back restores the text`, () => {
        expect(f.choices).toContain(f.unit!.metric);
        expect(f.choices).toContain(f.unit!.imperial);
        const start = raw(def);
        const value = inputOf(def).input[f.id] as Decimal | undefined;
        for (const u of f.choices!) {
          const next = changeUnit(def, start, opts, f.id, u);
          const out = run(def, next, opts);
          // Six figures are kept, inches to a hundredth
          if (value && out.ok) expect((out.input[f.id] as Decimal).div(value).minus(1).abs().toNumber()).toBeLessThan(u === 'ft+in' ? 1e-4 : 1e-5);
          expect(changeUnit(def, next, opts, f.id, f.unit!.metric)[f.id]).toBe(start[f.id]);
        }
      });
  it('changes only the field that was asked', () => {
    const start = raw(by('bmi'));
    const next = changeUnit(by('bmi'), start, opts, 'weight', 'st');
    expect(next.height).toBe(start.height);
    expect(next.weight_u).toBe('st');
  });
  it('an amount becomes a percentage of its base field and back', () => {
    const start = raw(by('mortgage'));
    const next = changeUnit(by('mortgage'), start, opts, 'down', '%');
    expect(next.down).toBe('20');
    expect(changeUnit(by('mortgage'), next, opts, 'down', 'money').down).toBe('60000');
  });
});

describe('example amounts and the currency', () => {
  it('follow a new currency, but a typed amount never changes', () => {
    const def = by('mortgage');
    const was = defaultRaw(def, { ...opts, todayIso: '2026-12-24' });
    const now = defaultRaw(def, { ...opts, moneyScale: 5000, todayIso: '2026-12-24' });
    const next = rescaleExamples(def, { ...was, price: '250000' }, was, now, new Set(['price']));
    expect(next.price).toBe('250000');
    expect(next.down).toBe(now.down);
    expect(next.rate).toBe(was.rate);
  });
  it('a typed amount that equals the example is still a typed amount', () => {
    const def = by('loan');
    const was = defaultRaw(def, { ...opts, todayIso: '2026-12-24' });
    const now = defaultRaw(def, { ...opts, moneyScale: 5000, todayIso: '2026-12-24' });
    expect(rescaleExamples(def, was, was, now, new Set(['amount'])).amount).toBe(was.amount);
  });
});
