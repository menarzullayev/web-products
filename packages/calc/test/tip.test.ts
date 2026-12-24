import { describe, expect, it } from 'vitest';
import def from '../src/calcs/tip.ts';
import { calc, errors, near, val } from './helpers.ts';

const all = (raw: Record<string, string> = {}) => {
  const r = calc(def, raw);
  return ['each', 'tipEach', 'totalTip', 'total'].map((k) => val(r, k).toString());
};

// Expected values: worked by hand (15% of 50 is 10% = 5 plus 5% = 2.5).
describe('tip', () => {
  it('splits the bill and the tip', () => expect(all()).toEqual(['28.75', '3.75', '7.5', '57.5']));
  it('rounds each share up and lets the tip grow', () => {
    expect(all({ round: 'up' })).toEqual(['29', '4', '8', '58']);
    expect(calc(def, { round: 'up' }).notes).toEqual(['rounded']);
    expect(all({ bill: '100', people: '3', round: 'up' })).toEqual(['39', '5.666666666666666666666666666666666666667', '17', '117']);
  });
  it('does not round a share that is already whole', () => {
    const r = calc(def, { bill: '100', tip: '20', people: '3', round: 'up' });
    expect(val(r, 'each').toString()).toBe('40');
    expect(r.notes).toEqual([]);
  });
  it('shares add back to the total when the division does not end', () => {
    const r = calc(def, { bill: '100', people: '3' });
    near(val(r, 'each'), '38.333333');
    near(val(r, 'each').times(3), '115');
  });
  it('works for one person without a tip', () => expect(all({ tip: '0', people: '1' })).toEqual(['50', '0', '0', '50']));
  it('rejects invalid input', () => {
    expect(errors(def, { bill: '0' })).toEqual({ bill: 'positive' });
    expect(errors(def, { tip: '-1' })).toEqual({ tip: 'negative' });
    expect(errors(def, { tip: '1001' })).toEqual({ tip: 'max' });
    expect(errors(def, { people: '0' })).toEqual({ people: 'min' });
    expect(errors(def, { people: '2.5' })).toEqual({ people: 'integer' });
    expect(errors(def, { people: '1001' })).toEqual({ people: 'max' });
    expect(errors(def, { bill: 'x' })).toEqual({ bill: 'number' });
  });
});
