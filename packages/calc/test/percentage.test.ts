import { describe, expect, it } from 'vitest';
import def from '../src/calcs/percentage.ts';
import { calc, errors, val } from './helpers.ts';

// Expected values: worked by hand from the definition of a percentage.
describe('percentage', () => {
  it('finds a part of a number', () => expect(val(calc(def), 'result').toString()).toBe('36'));
  it('has no binary rounding error', () =>
    expect(val(calc(def, { pct: '10', num: '0.7' }), 'result').toString()).toBe('0.07'));
  it('finds what percent one number is of another', () =>
    expect(val(calc(def, { mode: 'is', part: '45', whole: '60' }), 'result').toString()).toBe('75'));
  it('finds a percentage change', () => {
    expect(val(calc(def, { mode: 'change', from: '80', to: '100' }), 'result').toString()).toBe('25');
    expect(val(calc(def, { mode: 'change', from: '100', to: '80' }), 'result').toString()).toBe('-20');
  });
  it('adds and subtracts a percentage', () => {
    const r = calc(def, { mode: 'adjust', pct: '20', num: '50' });
    expect([val(r, 'up'), val(r, 'down')].map(String)).toEqual(['60', '40']);
  });
  it('change from 0 is undefined', () =>
    expect(errors(def, { mode: 'change', from: '0', to: '5' })).toEqual({ from: 'fromZero' }));
  it('a negative base divides by its absolute value and says so', () => {
    const r = calc(def, { mode: 'change', from: '-50', to: '-25' });
    expect(val(r, 'result').toString()).toBe('50');
    expect(r.notes).toEqual(['negativeBase']);
  });
  it('rejects a zero whole and text', () => {
    expect(errors(def, { mode: 'is', whole: '0' })).toEqual({ whole: 'divzero' });
    expect(errors(def, { pct: 'abc' })).toEqual({ pct: 'number' });
  });
  it('understands pasted values', () =>
    expect(val(calc(def, { pct: '15%', num: '$1,250.00' }), 'result').toString()).toBe('187.5'));
});
