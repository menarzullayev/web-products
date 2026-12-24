import { describe, expect, it } from 'vitest';
import { amortize, scheduleChart, type Schedule } from '../src/core/amortization.ts';
import { D } from '../src/core/decimal.ts';

const run = (p: string, rate: string, n: number) => amortize(D(p), D(rate), n);

function invariants(s: Schedule, principal: string, months: number) {
  expect(s.rows.length).toBeGreaterThan(0);
  expect(s.rows.length).toBeLessThanOrEqual(months);
  expect(s.rows.at(-1)!.balance.toString()).toBe('0');
  let paid = D(0);
  let parts = D(0);
  let balance = D(principal);
  for (const r of s.rows) {
    expect(r.principal.gte(0) && r.interest.gte(0) && r.balance.gte(0)).toBe(true);
    expect(r.payment.eq(r.principal.plus(r.interest))).toBe(true);
    balance = balance.minus(r.principal);
    expect(r.balance.eq(balance)).toBe(true);
    paid = paid.plus(r.payment);
    parts = parts.plus(r.principal);
  }
  expect(parts.eq(principal)).toBe(true);
  expect(paid.eq(s.totalPaid)).toBe(true);
  expect(s.totalPaid.minus(s.totalInterest).eq(principal)).toBe(true);
}

describe('amortize', () => {
  // Standard published payment tables for fixed-rate monthly loans
  it.each([
    ['100000', '6', 360, '599.55'],
    ['200000', '4', 360, '954.83'],
    ['100000', '5', 360, '536.82'],
    ['100000', '7', 360, '665.3'],
  ])('%s at %s%% for %i months', (p, rate, n, payment) => {
    const s = run(p, rate, n);
    expect(s.payment.toString()).toBe(payment);
    invariants(s, p, n);
  });
  it('splits the first payment into interest and principal', () => {
    // 100000 × 0.06 / 12 = 500 interest, the rest repays the loan
    const [first] = run('100000', '6', 360).rows;
    expect([first!.interest, first!.principal, first!.balance].map(String)).toEqual(['500', '99.55', '99900.45']);
  });
  it('works at 0%, the last payment taking the remainder', () => {
    const s = run('100', '0', 3);
    expect(s.rows.map((r) => r.payment.toString())).toEqual(['33.33', '33.33', '33.34']);
    expect(s.totalInterest.toString()).toBe('0');
  });
  it('handles a payment that rounds to 0', () => {
    const s = run('0.05', '0', 12);
    expect(s.payment.toString()).toBe('0');
    expect(s.rows.at(-1)!.payment.toString()).toBe('0.05');
    invariants(s, '0.05', 12);
  });
  it('stops when rounding up clears the loan early', () => {
    const s = run('0.06', '0', 12);
    expect([s.payment.toString(), s.rows.length]).toEqual(['0.01', 6]);
    invariants(s, '0.06', 12);
  });
  it('keeps its invariants over random loans', () => {
    let seed = 42;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    for (let i = 0; i < 300; i++) {
      const p = (random(i % 3 ? 100_000_000 : 1000) / 100 + 0.01).toFixed(2);
      const rate = i % 7 ? (random(i % 5 ? 3000 : 100_000) / 100).toFixed(2) : '0';
      const n = 1 + random(600);
      invariants(run(p, rate, n), p, n);
    }
  }, 60_000);
  it('charts at most 31 points from year 0', () => {
    for (const n of [1, 30, 360, 361, 600]) {
      const c = scheduleChart(run('100000', '6', n));
      expect(c.x.length).toBeLessThanOrEqual(31);
      expect(c.x[0]).toBe(0);
      expect(c.series[0]!.values[0]).toBe(100000);
      expect(c.series[0]!.values.at(-1)).toBe(0);
    }
  });
  it('rejects impossible input', () => {
    for (const [p, rate, n] of [['0', '5', 12], ['10', '-1', 12], ['10', '5', 0], ['10', '5', 601], ['10', '5', 1.5]] as const)
      expect(() => run(p, rate, n)).toThrow(RangeError);
  });
});
