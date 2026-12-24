import { describe, expect, it } from 'vitest';
import def from '../src/calcs/date-difference.ts';
import { toIso } from '../src/index.ts';
import { calc, errors, val } from './helpers.ts';

const num = (r: ReturnType<typeof calc>, k: string) => val(r, k).toNumber();
const added = (raw: Record<string, string>) => toIso(val(calc(def, { mode: 'add', months: '', days: '', ...raw }), 'result'));

// Day counts: Python datetime. Working days of January 2026: counted by hand (2 + 4 x 5).
describe('date-difference', () => {
  it('counts days between two dates', () => {
    const r = calc(def, { start: '2000-01-01', end: '2026-01-01' });
    expect(num(r, 'total')).toBe(9497);
    expect(val(r, 'span')).toEqual({ year: 26 });
    expect(val(r, 'weeks')).toEqual({ week: 1356, day: 5 });
    expect(num(r, 'working')).toBe(6783);
  });
  it('counts working days of a month', () => {
    const r = calc(def, { start: '2026-01-01', end: '2026-01-31', count: 'inclusive' });
    expect([num(r, 'total'), num(r, 'working')]).toEqual([31, 22]);
    expect(val(r, 'span')).toEqual({ month: 1 });
  });
  it('gives the same answer for swapped dates and says so', () => {
    const r = calc(def, { start: '2026-12-24', end: '2026-01-01' });
    expect(num(r, 'total')).toBe(357);
    expect(r.notes).toContain('swapped');
  });
  it('handles equal dates', () => {
    expect(num(calc(def, { end: '2026-01-01' }), 'total')).toBe(0);
    expect(num(calc(def, { end: '2026-01-01', count: 'inclusive' }), 'total')).toBe(1);
  });
  it('ends an impossible day on the last day of the month', () => {
    expect(added({ date: '2026-01-31', months: '1' })).toBe('2026-02-28');
    expect(added({ date: '2024-01-31', months: '1' })).toBe('2024-02-29');
    expect(added({ date: '2000-02-29', years: '1' })).toBe('2001-02-28');
    expect(added({ date: '2026-03-31', months: '1', op: 'subtract' })).toBe('2026-02-28');
  });
  it('adds months before days', () => expect(added({ date: '2026-01-31', months: '1', days: '10' })).toBe('2026-03-10'));
  it('adds weeks and days', () => {
    expect(added({ date: '2026-01-01', days: '100' })).toBe('2026-04-11');
    expect(added({ date: '2026-01-01', weeks: '2', op: 'subtract' })).toBe('2025-12-18');
  });
  it('refuses results outside the calendar and bad input', () => {
    const outside: Record<string, string>[] = [{ years: '8000' }, { days: '1e30' }, { years: '3000', op: 'subtract' }];
    for (const raw of outside)
      expect(errors(def, { mode: 'add', ...raw })).toEqual({ _: 'range' });
    expect(errors(def, { mode: 'add', days: '1.5' })).toEqual({ days: 'integer' });
    expect(errors(def, { start: '2026-02-30' })).toEqual({ start: 'date' });
  });
});
