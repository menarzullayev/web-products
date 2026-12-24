import { describe, expect, it } from 'vitest';
import def from '../src/calcs/scientific.ts';
import { calc, errors, val } from './helpers.ts';

// Expected values: the standard table of exact trigonometric values.
describe('scientific', () => {
  it('starts in degrees', () => expect(val(calc(def), 'result').toString()).toBe('16.5'));
  it('switches to radians', () => {
    expect(val(calc(def, { expr: 'sin(π÷6)', mode: 'rad' }), 'result').toString()).toBe('0.5');
    expect(val(calc(def, { expr: 'cos(180)' }), 'result').toString()).toBe('-1');
  });
  it('reports errors on the field', () => {
    expect(errors(def, { expr: 'tan(90)' })).toEqual({ expr: 'undefined' });
    expect(errors(def, { expr: '171!' })).toEqual({ expr: 'factorial' });
    expect(errors(def, { expr: 'sin(' })).toEqual({ expr: 'incomplete' });
  });
});
