import { describe, expect, it } from 'vitest';
import def from '../src/calcs/loan.ts';
import { calc, errors, val } from './helpers.ts';

describe('loan', () => {
  // Published payment tables: 20000 at 7.5% over 5 years; 100000 at 6% over 30 years
  it('finds the monthly payment', () => {
    const r = calc(def);
    expect(val(r, 'payment').toString()).toBe('400.76');
    expect(val(r, 'count').toString()).toBe('60');
    expect(val(calc(def, { amount: '100000', rate: '6', years: '30' }), 'payment').toString()).toBe('599.55');
  });
  it('totals match the schedule', () => {
    const r = calc(def);
    const paid = r.table!.rows.reduce((s, row) => s.plus(row[1] as never), val(r, 'totalPaid').times(0));
    expect(paid.toString()).toBe(val(r, 'totalPaid').toString());
    expect(val(r, 'totalPaid').minus(val(r, 'totalInterest')).toString()).toBe('20000');
    expect(String(r.table!.rows.at(-1)![4])).toBe('0');
  });
  it('accepts decimal years and a term in months', () => {
    expect(val(calc(def, { years: '2.5' }), 'count').toString()).toBe('30');
    expect(val(calc(def, { years: '18', years_u: 'mo' }), 'count').toString()).toBe('18');
    expect(val(calc(def, { years: '1', years_u: 'mo' }), 'count').toString()).toBe('1');
  });
  it('works at 0% and shows a different last payment only when there is one', () => {
    const r = calc(def, { amount: '100', rate: '0', years: '3', years_u: 'mo' });
    expect([val(r, 'payment'), val(r, 'lastPayment'), val(r, 'totalInterest')].map(String)).toEqual(['33.33', '33.34', '0']);
    const even = calc(def, { amount: '120', rate: '0', years: '1' });
    expect(even.more!.map((o) => o.key)).not.toContain('lastPayment');
  });
  it('rejects a term that is not 1 to 600 whole months', () => {
    for (const raw of [{ years: '2.3' }, { years: '1.5', years_u: 'mo' }] as Record<string, string>[])
      expect(errors(def, raw)).toEqual({ years: 'term' });
    for (const raw of [{ years: '51' }, { years: '601', years_u: 'mo' }] as Record<string, string>[]) expect(errors(def, raw)).toEqual({ years: 'max' });
    expect(errors(def, { years: '0' })).toEqual({ years: 'positive' });
  });
  it('rejects bad amounts and rates', () => {
    expect(errors(def, { amount: '0' })).toEqual({ amount: 'positive' });
    expect(errors(def, { rate: '-1' })).toEqual({ rate: 'negative' });
    expect(errors(def, { rate: '1001' })).toEqual({ rate: 'max' });
    expect(errors(def, { years: '-1' })).toEqual({ years: 'positive' });
  });
});
