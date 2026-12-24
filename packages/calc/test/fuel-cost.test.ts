import { describe, expect, it } from 'vitest';
import def from '../src/calcs/fuel-cost.ts';
import { defaultRaw, switchUnits } from '../src/index.ts';
import { calc, errors, near, val } from './helpers.ts';

const imperial = { units: 'imperial' } as const;

// Expected values: worked by hand; NIST SP 811 gives 1 US gallon = 3.785411784 L and 1 mile = 1.609344 km.
describe('fuel-cost', () => {
  it('finds fuel and cost', () => {
    // 300 km × 7.5 L/100 km = 22.5 L, at 1.20 = 27
    const r = calc(def);
    expect([val(r, 'fuel'), val(r, 'cost')].map(String)).toEqual(['22.5', '27']);
  });
  it('doubles a return trip and splits the cost', () => {
    const r = calc(def, { trip: 'return', people: '4' });
    expect([val(r, 'cost'), val(r, 'perPerson')].map(String)).toEqual(['54', '13.5']);
  });
  it('gives the same cost in imperial units', () => {
    // 100 mi at 25 mpg = 4 gal, at 3 per gallon = 12; the same trip in metric units
    const us = calc(def, { distance: '100', consumption: '25', price: '3' }, imperial);
    near(val(us, 'cost'), '12');
    near(val(us, 'fuel'), '15.141647', 5);
    const metric = calc(def, { distance: '160.9344', consumption: '9.4085833', price: '0.79251616' });
    near(val(metric, 'cost'), '12', 5);
  });
  it('converts the unit price together with scaled money', () => {
    const opts = { format: 'point', units: 'metric' } as const;
    const raw = defaultRaw(def, { ...opts, moneyScale: 10000, todayIso: '2026-12-24' });
    expect(raw.price).toBe('12000');
    // 12000 per litre × 3.785411784 = 45424.94 per US gallon
    near(val(calc(def, switchUnits(def, raw, opts, 'imperial'), imperial), 'cost'), '270000', 0);
    expect(switchUnits(def, raw, opts, 'imperial').price).toBe('45424.9');
  });
  it('rejects invalid input', () => {
    expect(errors(def, { consumption: '0' })).toEqual({ consumption: 'positive' });
    expect(errors(def, { consumption: '0' }, imperial)).toEqual({ consumption: 'positive' });
    expect(errors(def, { distance: '-1' })).toEqual({ distance: 'negative' });
    expect(errors(def, { price: '-1' })).toEqual({ price: 'negative' });
    expect(errors(def, { people: '0' })).toEqual({ people: 'min' });
    expect(errors(def, { people: '1.5' })).toEqual({ people: 'integer' });
    expect(errors(def, { people: '101' })).toEqual({ people: 'max' });
  });
});
