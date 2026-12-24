import { describe, expect, it } from 'vitest';
import def from '../src/calcs/grade.ts';
import { calc, errors, near, val } from './helpers.ts';

const final = (current: string, wanted: string, finalWeight: string) => calc(def, { mode: 'final', current, wanted, finalWeight });

// Expected values: worked by hand, and checked by putting the answer back into the weighted average.
describe('grade', () => {
  it('finds a weighted average', () => {
    // 88×30 + 76×30 + 92×40 = 8600, over 100
    const r = calc(def);
    expect(val(r, 'average').toString()).toBe('86');
    expect(r.notes).toEqual([]);
  });
  it('divides by the total weight when it is not 100', () => {
    // 90×20 + 60×30 = 3600, over 50
    const r = calc(def, { 'items.n': '2', 'items.0.score': '90', 'items.0.weight': '20', 'items.1.score': '60', 'items.1.weight': '30' });
    expect(val(r, 'average').toString()).toBe('72');
    expect(val(r, 'totalWeight').toString()).toBe('50');
    expect(r.notes).toEqual(['weightsNot100']);
  });
  it('finds the final exam score needed', () => {
    // 0.8 × 88 + 0.2 × 98 = 90
    expect(val(final('88', '90', '20'), 'needed').toString()).toBe('98');
    // 0.7 × 82 + 0.3 × 92 = 85
    expect(val(final('82', '85', '30'), 'needed').toString()).toBe('92');
    near(val(final('70', '80', '100'), 'needed'), '80');
  });
  it('says when the goal is out of reach or already met', () => {
    expect(final('60', '90', '20').notes).toEqual(['over100']);
    expect(final('95', '60', '20').notes).toEqual(['alreadySafe']);
    expect(final('100', '50', '50').notes).toEqual(['alreadySafe']);
    expect(final('100', '100', '50').notes).toEqual([]);
  });
  it('rejects invalid input', () => {
    expect(errors(def, { mode: 'final', finalWeight: '0' })).toEqual({ finalWeight: 'positive' });
    expect(errors(def, { mode: 'final', finalWeight: '101' })).toEqual({ finalWeight: 'max' });
    expect(errors(def, { mode: 'final', current: '-1' })).toEqual({ current: 'negative' });
    expect(errors(def, { 'items.0.score': 'x' })).toEqual({ 'items.0.score': 'number' });
    expect(errors(def, { 'items.n': '1', 'items.0.weight': '0' })).toEqual({ _: 'divzero' });
  });
});
