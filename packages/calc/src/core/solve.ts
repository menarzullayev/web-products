import { D, Decimal } from './decimal.ts';
import { activeFields, type Raw } from './run.ts';
import type { CalcDef, NumberField } from './types.ts';
import type { UnitSystem } from './units.ts';

export interface Solved {
  /** The value of the unknown field, in its metric unit. */
  value: Decimal;
  /** The main result this value really gives. */
  achieved: Decimal;
  exact: boolean;
}

/**
 * Finds the value of one field that gives a wanted main result. Works for any calculator whose result
 * moves in one direction with that field. Returns null when no allowed value reaches the target.
 */
export function solveFor(def: CalcDef, input: Record<string, any>, id: string, target: Decimal, units: UnitSystem): Solved | null {
  const f = activeFields(def, input as Raw).find((x) => x.id === id) as NumberField;
  const lo = f.above ?? f.min;
  const at = (x: Decimal): Decimal | null => {
    if ((f.above !== undefined && x.lte(f.above)) || (f.min !== undefined && x.lt(f.min)) || (f.max !== undefined && x.gt(f.max))) return null;
    const next = { ...input, [id]: x };
    try {
      if (!def.quick && def.validate?.(next)) return null;
      const v = def.quick ? def.quick(next) : (def.compute(next, { units }).main.v as Decimal);
      return v.isFinite() ? v : null;
    } catch {
      return null;
    }
  };
  // Two places are what a visitor sees of money; everything else is compared to ten figures
  const money = def.fields.length > 0 && def.compute({ ...input } as never, { units }).main.kind === 'money';
  const same = (v: Decimal | null) => !!v && (money ? v.toDecimalPlaces(2).eq(target.toDecimalPlaces(2)) : v.minus(target).abs().lte(target.abs().times('1e-10').plus('1e-12')));

  const now = Decimal.isDecimal(input[id]) && !(input[id] as Decimal).isZero() ? (input[id] as Decimal).abs() : D(1);
  const steps = Array.from({ length: 121 }, (_, i) => now.times(D(2).pow(i - 60)));
  const points = [...(lo === undefined ? steps.map((x) => x.neg()).reverse() : []), D(0), ...steps, ...(f.max ? [D(f.max)] : []), ...(lo === undefined ? [] : [D(lo)])]
    .sort((a, b) => a.cmp(b))
    .map((x) => ({ x, v: at(x) }))
    .filter((p): p is { x: Decimal; v: Decimal } => !!p.v);
  const brackets = points.slice(1).flatMap((p, i) => (points[i]!.v.minus(target).times(p.v.minus(target)).lte(0) && !points[i]!.v.eq(p.v) ? [[points[i]!, p] as const] : []));
  // Of several solutions the one nearest to what is typed
  brackets.sort((a, b) => a[0].x.minus(now).abs().cmp(b[0].x.minus(now).abs()));
  const found = brackets[0];
  if (!found) return null;
  let [a, b] = [found[0].x, found[1].x];
  const rising = found[1].v.gt(found[0].v);
  for (let i = 0; i < 110 && b.minus(a).gt(b.abs().times('1e-28')); i++) {
    const m = a.plus(b).div(2);
    const v = at(m);
    if (!v) return null;
    if (v.lt(target) === rising) a = m;
    else b = m;
  }
  const raw = a.plus(b).div(2);
  // A period is a whole number of months, a count a whole number
  if (f.unit?.metric === 'yr' || f.integer) {
    const per = f.integer ? 1 : 12;
    // The target is rounded to cents, so the nearest whole period may already give it
    const near = raw.times(per).toDecimalPlaces(0).div(per);
    const value = same(at(near)) ? near : raw.times(per).ceil().div(per);
    const achieved = at(value);
    return achieved && { value, achieved, exact: same(achieved) };
  }
  // The roundest number that gives the same result
  for (let dp = 0; dp <= 10; dp++) {
    const value = raw.toDecimalPlaces(dp);
    const achieved = at(value);
    if (same(achieved)) return { value, achieved: achieved!, exact: true };
  }
  const achieved = at(raw);
  return achieved && { value: raw.toSignificantDigits(12), achieved, exact: same(achieved) };
}
