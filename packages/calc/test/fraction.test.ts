import { describe, expect, it } from 'vitest';
import def from '../src/calcs/fraction.ts';
import { calc, errors, near, val } from './helpers.ts';

const two = (n1: string, d1: string, op: string, n2: string, d2: string) => calc(def, { n1, d1, op, n2, d2 });

// Expected values: worked by hand with cross multiplication.
describe('fraction', () => {
  it('adds with a common denominator', () => {
    const r = calc(def);
    expect([val(r, 'result'), val(r, 'mixed')]).toEqual(['17/12', '1 5/12']);
    near(val(r, 'decimal'), '1.416667');
  });
  it('subtracts, multiplies and divides', () => {
    expect(val(two('1', '6', 'sub', '1', '2'), 'result')).toBe('−1/3');
    expect(val(two('2', '3', 'mul', '3', '4'), 'result')).toBe('1/2');
    expect(val(two('3', '4', 'div', '-3', '8'), 'result')).toBe('−2');
  });
  it('keeps the sign in the numerator', () => {
    const r = calc(def, { mode: 'simplify', n: '7', d: '-5' });
    expect([val(r, 'result'), val(r, 'mixed')]).toEqual(['−7/5', '−1 2/5']);
  });
  it('simplifies, without a denominator for whole numbers', () => {
    // gcd(1071, 462) = 21 is the textbook example of Euclid's algorithm
    expect(val(calc(def, { mode: 'simplify', n: '1071', d: '462' }), 'result')).toBe('51/22');
    expect(val(calc(def, { mode: 'simplify', n: '0', d: '9' }), 'result')).toBe('0');
    expect(calc(def, { mode: 'simplify', n: '8', d: '4' }).more!.map((o) => o.key)).toEqual(['decimal']);
  });
  it('turns a decimal into a fraction', () => {
    expect(val(calc(def, { mode: 'decimal' }), 'result')).toBe('3/8');
    const r = calc(def, { mode: 'decimal', value: '-2.25' });
    expect([val(r, 'result'), val(r, 'mixed')]).toEqual(['−9/4', '−2 1/4']);
  });
  it('stays exact with large numbers', () =>
    // (10^15 - 1)/10^15 squared, by (a - 1)^2 = a^2 - 2a + 1
    expect(val(two('999999999999999', '1000000000000000', 'mul', '999999999999999', '1000000000000000'), 'result')).toBe(
      '999999999999998000000000000001/1000000000000000000000000000000',
    ));
  it('rejects zero denominators and division by zero', () => {
    expect(errors(def, { d1: '0' })).toEqual({ d1: 'divzero' });
    expect(errors(def, { d2: '0' })).toEqual({ d2: 'divzero' });
    expect(errors(def, { op: 'div', n2: '0' })).toEqual({ n2: 'divzero' });
    expect(errors(def, { mode: 'simplify', d: '0' })).toEqual({ d: 'divzero' });
  });
  it('rejects text, fractions and numbers out of range', () => {
    expect(errors(def, { n1: 'a' })).toEqual({ n1: 'number' });
    expect(errors(def, { n1: '1.5' })).toEqual({ n1: 'integer' });
    expect(errors(def, { n1: '1e16' })).toEqual({ n1: 'max' });
    expect(errors(def, { mode: 'decimal', value: '1e-16' })).toEqual({ value: 'places' });
  });
});
