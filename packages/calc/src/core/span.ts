import { addMonths, compareDates, isLeap, toDays, type PlainDate } from './date.ts';

/** A 29 February birthday falls on 1 March in non-leap years. */
export const birthdayIn = (birth: PlainDate, y: number): PlainDate =>
  birth.m === 2 && birth.d === 29 && !isLeap(y) ? { y, m: 3, d: 1 } : { y, m: birth.m, d: birth.d };

/**
 * Whole months from `from` to `to` (from <= to), each counted from the original start day, then the days left.
 * A month that lacks the start day ends on its last day, except the yearly date of a 29 February birthday.
 */
export function dateSpan(from: PlainDate, to: PlainDate, birthday = false) {
  const after = (n: number) => (birthday && n % 12 === 0 ? birthdayIn(from, from.y + n / 12) : addMonths(from, n));
  let total = (to.y - from.y) * 12 + to.m - from.m;
  if (compareDates(after(total), to) > 0) total--;
  return { total, years: Math.floor(total / 12), months: total % 12, days: toDays(to) - toDays(after(total)) };
}

/** Leaves out zero parts; if all are zero the last (smallest) one stays. */
export function nonZero<K extends string, V extends number | { isZero(): boolean }>(parts: Record<K, V>): Partial<Record<K, V>> {
  const all = Object.entries(parts) as [K, V][];
  const kept = all.filter(([, v]) => (typeof v === 'number' ? v !== 0 : !v.isZero()));
  return Object.fromEntries(kept.length ? kept : all.slice(-1)) as Partial<Record<K, V>>;
}
