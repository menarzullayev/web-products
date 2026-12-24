import { describe, expect, it } from 'vitest';
import def from '../src/calcs/average.ts';
import { calc, errors, val } from './helpers.ts';

const of = (values: string) => calc(def, { values });

describe('average', () => {
  // Wikipedia, "Average", comparison table: 1, 2, 2, 3, 4, 7, 9 has mean 4, median 3, mode 2
  it('matches a published example', () => {
    const r = of('1 2 2 3 4 7 9');
    expect([val(r, 'result'), val(r, 'median'), ...val(r, 'mode')].map(String)).toEqual(['4', '3', '2']);
    expect([val(r, 'sum'), val(r, 'count'), val(r, 'smallest'), val(r, 'largest'), val(r, 'range')].map(String)).toEqual(['28', '7', '1', '9', '8']);
  });
  // By hand: 72 / 6, middle pair 8 and 15
  it('averages the two middle values', () => {
    const r = calc(def);
    expect([val(r, 'result'), val(r, 'median')].map(String)).toEqual(['12', '11.5']);
  });
  it('sorts by value and lists every mode', () => {
    const r = of('10; -2; 10; -2; 9');
    expect(val(r, 'mode').map(String)).toEqual(['-2', '10']);
    expect(val(r, 'median').toString()).toBe('9');
  });
  it('has no mode when nothing repeats, and takes one value', () => {
    const r = of('7');
    expect(val(r, 'mode')).toBe('noMode');
    expect([val(r, 'result'), val(r, 'median'), val(r, 'range')].map(String)).toEqual(['7', '7', '0']);
  });
  it('has no binary rounding error', () => expect(val(of('0.1 0.2'), 'sum').toString()).toBe('0.3'));
  it('rejects text', () => expect(errors(def, { values: '1; two' })).toEqual({ values: 'list' }));
});
