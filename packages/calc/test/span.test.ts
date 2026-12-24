import { describe, expect, it } from 'vitest';
import { birthdayIn, dateSpan, nonZero } from '../src/core/span.ts';

const d = (iso: string) => {
  const [y = 0, m = 0, day = 0] = iso.split('-').map(Number);
  return { y, m, d: day };
};
const span = (a: string, b: string, birthday = false) => {
  const s = dateSpan(d(a), d(b), birthday);
  return [s.years, s.months, s.days];
};

// Expected values: counted by hand on a calendar.
describe('span', () => {
  it('uses real month lengths at month ends', () => {
    expect(span('2026-01-31', '2026-02-28')).toEqual([0, 1, 0]);
    expect(span('2026-01-31', '2026-03-01')).toEqual([0, 1, 1]);
    // The start day 31 is used again in March
    expect(span('2026-01-31', '2026-03-30')).toEqual([0, 1, 30]);
    expect(span('2026-01-31', '2026-03-31')).toEqual([0, 2, 0]);
  });
  it('follows the leap year rule in 1900 and 2000', () => {
    expect(span('1900-02-28', '1900-03-01')).toEqual([0, 0, 1]);
    expect(span('2000-02-28', '2000-03-01')).toEqual([0, 0, 2]);
  });
  it('counts a 29 February birthday on 1 March', () => {
    expect(span('2004-02-29', '2025-02-28', true)).toEqual([20, 11, 30]);
    expect(span('2004-02-29', '2025-03-01', true)).toEqual([21, 0, 0]);
    expect(span('2004-02-29', '2028-02-29', true)).toEqual([24, 0, 0]);
    expect(birthdayIn(d('2004-02-29'), 2100)).toEqual(d('2100-03-01'));
  });
  it('drops zero parts but keeps one', () => {
    expect(nonZero({ year: 1, month: 0, day: 0 })).toEqual({ year: 1 });
    expect(nonZero({ year: 0, month: 0, day: 0 })).toEqual({ day: 0 });
  });
});
