import { describe, expect, it } from 'vitest';
import def from '../src/calcs/ratio.ts';
import { calc, errors, val } from './helpers.ts';

// Expected values: by cross multiplication and by counting equal parts.
describe('ratio', () => {
  it('solves a proportion', () => {
    expect(val(calc(def), 'x').toString()).toBe('20');
    expect(val(calc(def, { a: '2', b: '5', c: '7' }), 'x').toString()).toBe('17.5');
  });
  it('simplifies whole and decimal ratios', () => {
    // 1920 x 1080 is the 16:9 picture format
    expect(val(calc(def, { mode: 'simplify', a: '1920', b: '1080' }), 'result')).toBe('16 : 9');
    expect(val(calc(def, { mode: 'simplify', a: '1.5', b: '2.25' }), 'result')).toBe('2 : 3');
    expect(val(calc(def, { mode: 'simplify', a: '0', b: '5' }), 'result')).toBe('0 : 1');
    expect(calc(def, { mode: 'simplify', a: '5', b: '0' }).more).toEqual([]);
  });
  it('splits an amount', () => {
    const r = calc(def, { mode: 'split' });
    expect([val(r, 'first'), val(r, 'second')].map(String)).toEqual(['150', '200']);
    const t = calc(def, { mode: 'split', a: '1', b: '2', amount: '100' });
    expect(val(t, 'first').plus(val(t, 'second')).toString()).toBe('100');
  });
  it('explains zeros', () => {
    expect(errors(def, { a: '0' })).toEqual({ a: 'zeroFirst' });
    expect(errors(def, { mode: 'simplify', a: '0', b: '0' })).toEqual({ a: 'bothZero' });
    expect(errors(def, { mode: 'split', a: '0', b: '0' })).toEqual({ a: 'bothZero' });
    expect(val(calc(def, { b: '0' }), 'x').toString()).toBe('0');
  });
  it('rejects negatives, text and too many decimals', () => {
    expect(errors(def, { a: '-1' })).toEqual({ a: 'negative' });
    expect(errors(def, { b: 'x' })).toEqual({ b: 'number' });
    expect(errors(def, { mode: 'simplify', b: '1e-16' })).toEqual({ b: 'places' });
  });
});
