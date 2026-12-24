import { expect } from 'vitest';
import { defaultRaw, run, type CalcDef, type Decimal, type NumberFormat, type Raw, type Result, type UnitSystem, type Val } from '../src/index.ts';

interface Opts { units?: UnitSystem; format?: NumberFormat }
const full = (o: Opts) => ({ units: o.units ?? 'metric', format: o.format ?? 'point' }) as const;

/** Runs a calculator with the page defaults, overridden by `raw` (exactly what a visitor types). */
export function outcome(def: CalcDef, raw: Raw = {}, o: Opts = {}) {
  return run(def, { ...defaultRaw(def, { ...full(o), todayIso: '2026-12-24' }), ...raw }, full(o));
}
export function calc(def: CalcDef, raw: Raw = {}, o: Opts = {}): Result {
  const out = outcome(def, raw, o);
  if (!out.ok) throw new Error(`expected a result, got ${JSON.stringify(out)}`);
  return out.result;
}
/** Error keys: field errors, or `_` for a general message. */
export function errors(def: CalcDef, raw: Raw = {}, o: Opts = {}): Record<string, string> {
  const out = outcome(def, raw, o);
  if (out.ok) throw new Error('expected an error');
  return out.message ? { ...out.errors, _: out.message } : out.errors;
}
/** Finds one output (main or more) by key. Quantities stay in the metric unit. */
export function val(r: Result, key: string): any {
  const o = [r.main, ...(r.more ?? [])].find((x) => x.key === key) as Val | undefined;
  if (!o) throw new Error(`no output "${key}"`);
  return o.v;
}
/** Decimal comparison to `places` decimals. */
export const near = (v: Decimal, expected: string | number, places = 6) =>
  expect(v.toDecimalPlaces(places).toNumber()).toBeCloseTo(Number(expected), places);
