import { describe, expect, it } from 'vitest';
import def from '../src/calcs/bmi.ts';
import { calc, errors, near, val } from './helpers.ts';

describe('bmi', () => {
  // CDC worked examples: 68 kg at 165 cm is 24.98; 150 lb at 5 ft 5 in is 24.96 (703 x lb / in²)
  it('matches the published metric example', () => near(val(calc(def, { height: '165', weight: '68' }), 'bmi'), '24.98', 2));
  it('matches the published imperial example', () =>
    near(val(calc(def, { height: '5', height_in: '5', weight: '150' }, { units: 'imperial' }), 'bmi'), '24.96', 2));
  it('accepts 12 or more inches', () => {
    const o = { units: 'imperial' } as const;
    const a = val(calc(def, { height: '5', height_in: '14', weight: '170' }, o), 'bmi');
    expect(a.toString()).toBe(val(calc(def, { height: '6', height_in: '2', weight: '170' }, o), 'bmi').toString());
  });
  // WHO adult cut-offs; at 200 cm the BMI is weight / 4
  it.each([
    ['73.99', 'underweight'],
    ['74', 'normal'],
    ['99.99', 'normal'],
    ['100', 'overweight'],
    ['119.99', 'overweight'],
    ['120', 'obesity1'],
    ['140', 'obesity2'],
    ['160', 'obesity3'],
  ])('%s kg at 200 cm is %s', (weight, name) => expect(val(calc(def, { height: '200', weight }), 'category')).toBe(name));
  it('gives the weight range for BMI 18.5 to 25', () => {
    const r = calc(def, { height: '200' });
    expect([val(r, 'rangeLow'), val(r, 'rangeHigh')].map(String)).toEqual(['74', '100']);
  });
  it('has no category below age 20', () => {
    const r = calc(def, { age: '19' });
    expect(r.more).toBeUndefined();
    expect(r.notes).toEqual(['under20']);
    expect(val(calc(def, { age: '20' }), 'category')).toBe('normal');
  });
  it('rejects zero height and values outside the limits', () => {
    expect(errors(def, { height: '0' })).toEqual({ height: 'positive' });
    expect(errors(def, { height: '0', height_in: '0' }, { units: 'imperial' })).toEqual({ height: 'positive' });
    expect(errors(def, { height: '301', weight: '701', age: '1' })).toEqual({ height: 'max', weight: 'max', age: 'min' });
    expect(errors(def, { weight: '0', age: '20.5' })).toEqual({ weight: 'positive', age: 'integer' });
  });
});
