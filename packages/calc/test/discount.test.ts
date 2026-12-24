import { describe, expect, it } from 'vitest';
import def from '../src/calcs/discount.ts';
import { calc, errors, val } from './helpers.ts';

const s = (raw: Record<string, string>, key: string) => val(calc(def, raw), key).toString();

// Expected values: worked by hand (a quarter of 80 is 20; 0.8 × 0.9 = 0.72).
describe('discount', () => {
  it('finds the final price and the saving', () => {
    expect([s({}, 'final'), s({}, 'save'), s({}, 'total')]).toEqual(['60', '20', '25']);
  });
  it('applies the second discount to the reduced price', () => {
    const raw = { price: '100', percent: '20', extra: '10' };
    expect([s(raw, 'final'), s(raw, 'save'), s(raw, 'total')]).toEqual(['72', '28', '28']);
  });
  it('keeps exact decimals', () => expect(s({ price: '19.99', percent: '15' }, 'final')).toBe('16.9915'));
  it('allows 0% and 100%', () => {
    expect(s({ percent: '0' }, 'final')).toBe('80');
    expect(s({ percent: '100' }, 'final')).toBe('0');
  });
  it('finds the percent from two prices', () => {
    const raw = { mode: 'percent', price: '80', sale: '60' };
    expect([s(raw, 'off'), s(raw, 'save')]).toEqual(['25', '20']);
  });
  it('finds the original price, the reverse of the first mode', () => {
    const raw = { mode: 'original', sale: '60', percent: '25' };
    expect([s(raw, 'original'), s(raw, 'save')]).toEqual(['80', '20']);
  });
  it('rejects impossible input', () => {
    expect(errors(def, { mode: 'percent', price: '50', sale: '60' })).toEqual({ sale: 'higher' });
    expect(errors(def, { mode: 'percent', price: '0', sale: '0' })).toEqual({ price: 'divzero' });
    expect(errors(def, { mode: 'original', percent: '100' })).toEqual({ percent: 'full' });
    expect(errors(def, { percent: '101' })).toEqual({ percent: 'max' });
    expect(errors(def, { extra: '-1' })).toEqual({ extra: 'negative' });
    expect(errors(def, { price: 'abc' })).toEqual({ price: 'number' });
  });
});
