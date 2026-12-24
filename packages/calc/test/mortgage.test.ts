import { describe, expect, it } from 'vitest';
import def from '../src/calcs/mortgage.ts';
import { calc, errors, near, val } from './helpers.ts';

describe('mortgage', () => {
  // Published payment tables: 240000 at 6.5% and 200000 at 4%, both over 30 years
  it('finds the loan and its monthly payment', () => {
    const r = calc(def);
    expect([val(r, 'loan'), val(r, 'downPct'), val(r, 'payment')].map(String)).toEqual(['240000', '20', '1516.96']);
    expect(val(calc(def, { price: '250000', down: '50000', rate: '4' }), 'payment').toString()).toBe('954.83');
  });
  it('repays the loan exactly', () => {
    const r = calc(def);
    expect(r.table!.rows).toHaveLength(360);
    expect(String(r.table!.rows.at(-1)![4])).toBe('0');
    expect(val(r, 'totalPaid').minus(val(r, 'totalInterest')).toString()).toBe('240000');
  });
  it('adds tax and insurance to the monthly cost only when given', () => {
    expect(calc(def).more!.map((o) => o.key)).not.toContain('monthly');
    // 1516.96 + (3600 + 1200) / 12
    near(val(calc(def, { tax: '3600', insurance: '1200' }), 'monthly'), '1916.96');
    near(val(calc(def, { tax: '3600' }), 'monthly'), '1816.96');
  });
  it('works at 0% and with no down payment', () => {
    const r = calc(def, { price: '120000', down: '0', rate: '0', years: '10' });
    expect([val(r, 'payment'), val(r, 'totalInterest'), val(r, 'downPct')].map(String)).toEqual(['1000', '0', '0']);
  });
  it('works at 0% over 30 years', () => {
    expect(val(calc(def, { price: '135000', down: '0', rate: '0', years: '30' }), 'payment').toString()).toBe('375');
  });
  it('takes a down payment and yearly costs as a percentage of the price', () => {
    const r = calc(def, { down: '20', down_u: '%', tax: '1.2', tax_u: '%' });
    // 1.2% of 300000 = 3600 a year = 300 a month
    expect([val(r, 'loan'), val(r, 'payment'), val(r, 'monthly')].map(String)).toEqual(['240000', '1516.96', '1816.96']);
  });
  it('splits the monthly cost into parts that add up to it', () => {
    const r = calc(def, { tax: '3600', insurance: '1200', pmi: '600', other: '240', fee: '45' });
    expect(r.parts!.map((p) => p.key)).toEqual(['firstPrincipal', 'firstInterest', 'tax', 'insurance', 'pmi', 'other', 'fee']);
    // 1516.96 + 300 + 100 + 50 + 20 + 45
    expect(val(r, 'monthly').toString()).toBe('2031.96');
    expect(r.parts!.reduce((s, p) => s.plus(p.v), val(r, 'monthly').times(0)).toString()).toBe('2031.96');
  });
  it('needs a down payment below the price', () => {
    expect(errors(def, { down: '300000' })).toEqual({ down: 'down' });
    expect(errors(def, { down: '400000' })).toEqual({ down: 'down' });
  });
  it('rejects bad input', () => {
    expect(errors(def, { down: '-1' })).toEqual({ down: 'negative' });
    expect(errors(def, { years: '0' })).toEqual({ years: 'positive' });
    expect(errors(def, { years: '51' })).toEqual({ years: 'max' });
    expect(errors(def, { years: '2.3' })).toEqual({ years: 'months' });
    expect(errors(def, { tax: '-5' })).toEqual({ tax: 'negative' });
  });
});
