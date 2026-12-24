import { describe, expect, it } from 'vitest';
import def from '../src/calcs/basic.ts';
import { D } from '../src/index.ts';
import { calc, errors, val } from './helpers.ts';

// Expected values: worked by hand.
describe('basic', () => {
  it('computes the default', () => expect(val(calc(def), 'result').toString()).toBe('620'));
  it('computes with percent', () => expect(val(calc(def, { expr: '80−25%' }), 'result').toString()).toBe('60'));
  it('says what a percentage added or took off', () => {
    const plus = calc(def, { expr: '100+10%' });
    expect(val(plus, 'result').toString()).toBe('110');
    expect(plus.notes).toMatchObject([{ key: 'percentAdded', vars: { amount: { v: D(10) }, base: { v: D(100) } } }]);
    expect(calc(def, { expr: '100−10%' }).notes).toMatchObject([{ key: 'percentOff' }]);
    for (const expr of ['100×10%', '100÷10%', '10%', '5+5']) expect(calc(def, { expr }).notes, expr).toEqual([]);
  });
  it('reads a decimal comma beside an operator', () => expect(val(calc(def, { expr: '7,5+1' }, { format: 'comma' }), 'result').toString()).toBe('8.5'));
  it('reads a decimal comma', () =>
    expect(val(calc(def, { expr: '1,5×4' }, { format: 'comma' }), 'result').toString()).toBe('6'));
  it('reports errors on the field', () => {
    for (const [expr, key] of [['7+', 'incomplete'], ['7)', 'syntax'], ['1÷0', 'divzero'], ['2.5!', 'factorial'], ['sin(1)', 'syntax']])
      expect(errors(def, { expr: expr! }), expr).toEqual({ expr: key });
  });
});
