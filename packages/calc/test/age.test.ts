import { describe, expect, it } from 'vitest';
import def from '../src/calcs/age.ts';
import { toIso } from '../src/index.ts';
import { calc, errors, val } from './helpers.ts';

const num = (r: ReturnType<typeof calc>, k: string) => val(r, k).toNumber();

// Day counts and weekdays: Python datetime. Years, months and days: counted by hand.
describe('age', () => {
  it('gives the age and the totals', () => {
    const r = calc(def);
    expect(val(r, 'result')).toEqual({ year: 32, month: 7, day: 7 });
    expect(['months', 'weeks', 'days', 'until'].map((k) => num(r, k))).toEqual([391, 1701, 11909, 144]);
    expect(toIso(val(r, 'next'))).toBe('2027-05-17');
  });
  it('handles more than 150 years', () => {
    const r = calc(def, { birth: '1850-01-01', on: '2026-01-01' });
    expect(val(r, 'result')).toEqual({ year: 176 });
    expect(num(r, 'days')).toBe(64283);
  });
  it('is zero days on the day of birth', () => {
    const r = calc(def, { birth: '2026-12-24' });
    expect(val(r, 'result')).toEqual({ day: 0 });
    expect(num(r, 'until')).toBe(0);
  });
  it('has 0 days to wait on a birthday', () => expect(num(calc(def, { on: '2026-05-17' }), 'until')).toBe(0));
  it('waits for 1 March with a 29 February birthday', () => {
    const before = calc(def, { birth: '2004-02-29', on: '2025-02-28' });
    expect(val(before, 'result')).toEqual({ year: 20, month: 11, day: 30 });
    expect(num(before, 'until')).toBe(1);
    expect(before.notes).toEqual(['leapBirthday']);
    const on = calc(def, { birth: '2004-02-29', on: '2025-03-01' });
    expect(val(on, 'result')).toEqual({ year: 21 });
    expect(num(on, 'until')).toBe(0);
  });
  it('rejects a date before birth and dates that do not exist', () => {
    expect(errors(def, { on: '1990-01-01' })).toEqual({ on: 'order' });
    expect(errors(def, { birth: '1900-02-29' })).toEqual({ birth: 'date' });
  });
});
