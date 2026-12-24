import { describe, expect, it } from 'vitest';
import def from '../src/calcs/gpa.ts';
import type { Raw } from '../src/index.ts';
import { calc, errors, near, outcome, val } from './helpers.ts';

const rows = (...list: [string, string][]): Raw => ({
  'courses.n': String(list.length),
  ...Object.fromEntries(list.flatMap(([grade, credits], i) => [[`courses.${i}.grade`, grade], [`courses.${i}.credits`, credits]])),
});

// Expected values: worked by hand with the registrar's method, quality points divided by credit hours.
describe('gpa', () => {
  it('weights grade points by credits', () => {
    // 3×4 + 4×3.3 + 3×3.7 = 36.3 over 10 credits
    const r = calc(def);
    expect([val(r, 'gpa'), val(r, 'credits'), val(r, 'points')].map(String)).toEqual(['3.63', '10', '36.3']);
  });
  it('handles failed and half-credit courses', () => {
    // 4×4 + 3×0 + 0.5×2 = 17 over 7.5 credits
    near(val(calc(def, rows(['a', '4'], ['f', '3'], ['c', '0.5'])), 'gpa'), '2.266667');
  });
  it('uses the 4.0 scale for every grade', () => {
    const scale = { aPlus: '4', a: '4', aMinus: '3.7', bPlus: '3.3', b: '3', bMinus: '2.7', cPlus: '2.3', c: '2', cMinus: '1.7', dPlus: '1.3', d: '1', dMinus: '0.7', f: '0' };
    for (const [grade, points] of Object.entries(scale)) expect(val(calc(def, rows([grade, '1'])), 'gpa').toString()).toBe(points);
  });
  it('combines with earlier terms', () => {
    // 3.0 over 30 credits plus 4.0 over 15 credits = 150 over 45
    near(val(calc(def, { ...rows(['a', '15']), prevGpa: '3', prevCredits: '30' }), 'cumulative'), '3.333333');
  });
  it('needs both earlier values', () => {
    expect(errors(def, { prevGpa: '3' })).toEqual({ prevCredits: 'both' });
    expect(errors(def, { prevCredits: '30' })).toEqual({ prevGpa: 'both' });
  });
  it('cannot divide by zero credits', () => expect(errors(def, rows(['a', '0']))).toEqual({ _: 'divzero' }));
  it('rejects invalid input', () => {
    expect(errors(def, rows(['a', '-1']))).toEqual({ 'courses.0.credits': 'negative' });
    expect(errors(def, rows(['a', 'x']))).toEqual({ 'courses.0.credits': 'number' });
    expect(errors(def, { prevGpa: '6', prevCredits: '1' })).toEqual({ prevGpa: 'max' });
    expect(outcome(def, rows(['a', ''])).ok).toBe(false);
  });
});
