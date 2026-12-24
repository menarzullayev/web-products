import { describe, expect, it } from 'vitest';
import def from '../src/calcs/salary.ts';
import { calc, errors, near, val } from './helpers.ts';

const keys = ['year', 'month', 'fortnight', 'week', 'day', 'hour'];
const all = (raw: Record<string, string>) => {
  const r = calc(def, raw);
  return keys.map((k) => val(r, k).toFixed(2));
};

describe('salary', () => {
  // The usual 2,080-hour work year (40 h × 52 weeks)
  it('converts an hourly wage', () => expect(all({})).toEqual(['52000.00', '4333.33', '2000.00', '1000.00', '200.00', '25.00']));
  // US federal minimum wage: $7.25 an hour is $15,080 a year for full-time work (US Department of Labor)
  it('matches the full-time minimum wage figure', () => expect(val(calc(def, { amount: '7.25' }), 'year').toString()).toBe('15080'));
  it('converts from every period', () => {
    for (const [per, amount] of [['day', '200'], ['week', '1000'], ['year', '52000']] as const)
      expect(val(calc(def, { per, amount }), 'hour').toString()).toBe('25');
    expect(val(calc(def, { per: 'month', amount: '5000' }), 'year').toString()).toBe('60000');
  });
  it('goes there and back with unpaid weeks and part days', () => {
    const custom = { hours: '37.5', days: '4.5', weeks: '48' };
    const r = calc(def, { ...custom, per: 'year', amount: '50000' });
    for (const per of ['hour', 'day', 'week', 'month'])
      near(val(calc(def, { ...custom, per, amount: val(r, per).toFixed() }), 'year'), 50000, 8);
  });
  it('accepts zero pay and the upper limits', () => {
    expect(val(calc(def, { amount: '0' }), 'year').toString()).toBe('0');
    expect(val(calc(def, { hours: '168', days: '7', weeks: '53' }), 'year').toString()).toBe('222600');
  });
  it('rejects bad input', () => {
    expect(errors(def, { amount: '-1' })).toEqual({ amount: 'negative' });
    expect(errors(def, { hours: '0', days: '8', weeks: '54' })).toEqual({ hours: 'positive', days: 'max', weeks: 'max' });
    expect(errors(def, { hours: '169' })).toEqual({ hours: 'max' });
  });
});
