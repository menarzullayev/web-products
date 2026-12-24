import { describe, expect, it } from 'vitest';
import def from '../src/calcs/savings-goal.ts';
import { calc, errors, near, val } from './helpers.ts';

const plain = { saved: '', rate: '6' };

describe('savings-goal', () => {
  // Sinking fund d = G·i / ((1+i)^n - 1): the textbook $10,000 in 5 years at 6% needs $143.33 a month
  it('finds the monthly deposit, rounded up to cents', () => {
    expect(val(calc(def, { ...plain, goal: '10000' }), 'monthly').toString()).toBe('143.33');
    // The annuity table value of $100 a month for 10 years at 6% is $16,387.93
    expect(val(calc(def, { ...plain, goal: '16387.93', years: '10' }), 'monthly').toString()).toBe('100');
    expect(val(calc(def, { ...plain, goal: '16387.94', years: '10' }), 'monthly').toString()).toBe('100.01');
  });
  it('really reaches the goal, checked month by month', () => {
    const r = calc(def, { goal: '20000', saved: '2000', rate: '4', years: '5' });
    const d = val(r, 'monthly').toNumber();
    const run = (dep: number) => Array.from({ length: 60 }).reduce<number>((b) => b * (1 + 0.04 / 12) + dep, 2000);
    expect(run(d)).toBeGreaterThanOrEqual(20000);
    expect(run(d - 0.01)).toBeLessThan(20000);
    expect(val(r, 'balance').toNumber()).toBeCloseTo(run(d), 4);
  });
  it('works at 0% and with an exact result', () => {
    expect(val(calc(def, { goal: '1200', saved: '', rate: '0', years: '1' }), 'monthly').toString()).toBe('100');
    expect(val(calc(def, { goal: '1000', saved: '', rate: '0', years: '1' }), 'monthly').toString()).toBe('83.34');
  });
  it('a goal that is already reached is said in words, with the surplus and the final amount', () => {
    // 2000 at 0% stays 2000; at 6% monthly for one year 2000 × 1.005^12 = 2123.36
    const r = calc(def, { goal: '1000', saved: '2000', rate: '0', years: '1' });
    expect(r.main).toMatchObject({ kind: 'text', v: 'reached' });
    expect([val(r, 'surplus'), val(r, 'balance')].map(String)).toEqual(['1000', '2000']);
    near(val(calc(def, { goal: '1000', saved: '2000', rate: '6', years: '1' }), 'balance'), '2123.36', 2);
    expect(val(calc(def, { goal: '1000', saved: '1000' }), 'surplus').toString()).toBe('0');
  });
  it('savings that grow to the goal by themselves need no deposit', () => {
    const r = calc(def, { goal: '1000', saved: '990', rate: '6', years: '1' });
    expect(val(r, 'monthly').toString()).toBe('0');
    expect(r.notes).toEqual(['already']);
  });
  it('finds the time', () => {
    const t = (raw: Record<string, string>) => val(calc(def, { mode: 'time', saved: '', ...raw }), 'time');
    expect(t({ goal: '16387.93', deposit: '100', rate: '6' })).toEqual({ year: 10 });
    expect(t({ goal: '1250', deposit: '100', rate: '0' })).toEqual({ year: 1, month: 1 });
    expect(t({ goal: '250', deposit: '100', rate: '0' })).toEqual({ month: 3 });
    expect(t({ goal: '120000', deposit: '100', rate: '0' })).toEqual({ year: 100 });
  });
  it('rejects bad input', () => {
    expect(errors(def, { years: '1.01' })).toEqual({ years: 'months' });
    expect(errors(def, { rate: '-1' })).toEqual({ rate: 'negative' });
    expect(errors(def, { goal: '0' })).toEqual({ goal: 'positive' });
    expect(errors(def, { mode: 'time', saved: '20000' })).toEqual({ goal: 'reached' });
    expect(errors(def, { mode: 'time', deposit: '0', saved: '', rate: '4' })).toEqual({ deposit: 'never' });
    expect(errors(def, { mode: 'time', deposit: '100', saved: '', rate: '0', goal: '120001' })).toEqual({ deposit: 'never' });
  });
});
