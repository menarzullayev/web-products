import { describe, expect, it } from 'vitest';
import def from '../src/calcs/compound-interest.ts';
import { calc, errors, near, val } from './helpers.ts';

const lump = { principal: '1000', monthly: '', rate: '5', years: '10' };
const cents = (raw: Record<string, string>, key = 'balance') => val(calc(def, raw), key).toFixed(2);

describe('compound-interest', () => {
  // Textbook values of A = P(1 + r/n)^(nt) for $1,000 at 5% over 10 years
  it('matches published lump sum values', () => {
    expect(cents(lump)).toBe('1628.89');
    expect(cents({ ...lump, freq: 'halfYearly' })).toBe('1638.62');
    expect(cents({ ...lump, freq: 'quarterly' })).toBe('1643.62');
    expect(cents({ ...lump, freq: 'monthly' })).toBe('1647.01');
    expect(cents({ ...lump, freq: 'daily' })).toBe('1648.66');
  });
  // Ordinary annuity: FV = d((1+i)^n - 1)/i, standard table values
  it('matches published annuity values', () => {
    expect(cents({ principal: '0', monthly: '100', rate: '6', years: '10', freq: 'monthly' })).toBe('16387.93');
    expect(cents({ principal: '0', monthly: '500', rate: '6', years: '1', freq: 'monthly' })).toBe('6167.78');
  });
  it('agrees with a month by month simulation', () => {
    for (const [freq, n] of [['yearly', 1], ['monthly', 12], ['daily', 365]] as const) {
      const m = (1 + 0.07 / n) ** (n / 12) - 1;
      let b = 5000;
      for (let k = 0; k < 90; k++) b = b * (1 + m) + 250;
      const r = calc(def, { principal: '5000', monthly: '250', rate: '7', years: '7.5', freq });
      near(val(r, 'balance'), b, 4);
      expect(val(r, 'deposited').toString()).toBe('27500');
      expect(r.table!.rows).toHaveLength(8);
      expect(String(r.table!.rows[7]![0])).toBe('7.5');
      expect(r.table!.rows[7]![3]).toEqual(val(r, 'balance'));
    }
  });
  it('gives the effective yearly rate', () => near(val(calc(def, { rate: '12', freq: 'monthly' }), 'effective'), '12.682503', 6));
  it('works at 0% and at a negative rate', () => {
    expect(cents({ rate: '0' })).toBe('22000.00');
    const r = calc(def, { ...lump, rate: '-10', years: '2' });
    expect(val(r, 'balance').toFixed(2)).toBe('810.00');
    expect(r.chart).toBeUndefined();
  });
  it('keeps the chart short', () => expect(calc(def, { years: '100' }).chart!.x).toHaveLength(101));
  it('rejects bad input', () => {
    expect(errors(def, { years: '1.1' })).toEqual({ years: 'months' });
    expect(errors(def, { years: '0' })).toEqual({ years: 'positive' });
    expect(errors(def, { years: '101' })).toEqual({ years: 'max' });
    expect(errors(def, { rate: '-100' })).toEqual({ rate: 'min' });
    expect(errors(def, { rate: '1001' })).toEqual({ rate: 'max' });
    expect(errors(def, { principal: '-1' })).toEqual({ principal: 'negative' });
    expect(errors(def, { rate: '1000', years: '100', freq: 'daily' })).toEqual({ _: 'overflow' });
  });
});
