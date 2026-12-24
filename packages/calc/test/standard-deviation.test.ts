import { describe, expect, it } from 'vitest';
import def from '../src/calcs/standard-deviation.ts';
import { calc, errors, near, val } from './helpers.ts';

describe('standard-deviation', () => {
  // Wikipedia "Standard deviation", basic examples: population sd of 2,4,4,4,5,5,7,9 is 2
  it('population of the textbook data', () => {
    const r = calc(def, { mode: 'population' });
    expect(['sd', 'variance', 'mean', 'ss', 'count'].map((k) => String(val(r, k)))).toEqual(['2', '4', '5', '32', '8']);
    expect(r.more!.some((o) => o.key === 'se')).toBe(false);
  });
  // Same data as a sample: variance 32/7, checked by hand
  it('sample of the textbook data', () => {
    const r = calc(def);
    near(val(r, 'variance'), '4.571428571');
    near(val(r, 'sd'), '2.138089935');
    near(val(r, 'se'), '0.755928946');
  });
  // Independent method: the shortcut Σx² − nx̄²: 55 − 45 = 10
  it('agrees with the sum-of-squares shortcut', () => {
    const r = calc(def, { values: '1, 2, 3, 4, 5' });
    expect([String(val(r, 'ss')), String(val(r, 'variance'))]).toEqual(['10', '2.5']);
  });
  it('handles negatives and decimals', () =>
    expect(String(val(calc(def, { mode: 'population', values: '-1.5; 1.5' }), 'sd'))).toBe('1.5'));
  it('one value: population 0, sample too few', () => {
    expect(String(val(calc(def, { mode: 'population', values: '7' }), 'sd'))).toBe('0');
    expect(errors(def, { values: '7' })).toEqual({ values: 'fewItems' });
  });
  it('rejects text', () => expect(errors(def, { values: '1, two, 3' })).toEqual({ values: 'list' }));
});
