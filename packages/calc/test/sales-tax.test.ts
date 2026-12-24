import { describe, expect, it } from 'vitest';
import def from '../src/calcs/sales-tax.ts';
import { calc, errors, near, val } from './helpers.ts';

const s = (raw: Record<string, string>, key: string) => val(calc(def, raw), key).toString();

// Expected values: worked by hand; with a 20% rate the tax is one sixth of the total.
describe('sales-tax', () => {
  it('adds tax', () => {
    expect([s({}, 'total'), s({}, 'tax')]).toEqual(['108', '8']);
    expect(s({ net: '19.99', rate: '7.5' }, 'total')).toBe('21.48925');
  });
  it('removes tax from a total', () => {
    const raw = { mode: 'remove', gross: '120', rate: '20' };
    expect([s(raw, 'net'), s(raw, 'tax')]).toEqual(['100', '20']);
    near(val(calc(def, { mode: 'remove', gross: '100', rate: '20' }), 'tax'), '16.666667');
  });
  it('adding and then removing returns the start', () => {
    const total = s({ net: '37.45', rate: '13' }, 'total');
    expect(s({ mode: 'remove', gross: total, rate: '13' }, 'net')).toBe('37.45');
  });
  it('a zero rate changes nothing', () => {
    expect(s({ rate: '0' }, 'total')).toBe('100');
    expect(s({ mode: 'remove', rate: '0' }, 'net')).toBe('108');
  });
  it('rejects negatives and text', () => {
    expect(errors(def, { rate: '-1' })).toEqual({ rate: 'negative' });
    expect(errors(def, { net: '-1' })).toEqual({ net: 'negative' });
    expect(errors(def, { mode: 'remove', gross: 'x' })).toEqual({ gross: 'number' });
  });
});
