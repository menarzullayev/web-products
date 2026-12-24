import { describe, expect, it } from 'vitest';
import { compile, extrema, intersections, roots, sample, ticks } from '../src/core/graph.ts';
import { evaluate } from '../src/core/expr.ts';
import { SCIENTIFIC } from '../src/core/functions.ts';
import { D } from '../src/index.ts';

const f = (s: string, angle: 'deg' | 'rad' = 'rad') => compile(s, angle);
const close = (got: number[], want: number[]) => {
  expect(got.length, `${got} for ${want}`).toBe(want.length);
  got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 6));
};

describe('compile', () => {
  it('agrees with the exact evaluator', () => {
    for (const s of ['x^2−3x+1', 'sin(x)÷x', '√(x)+∛(x)', '2^x', 'ln(x)×log(x)', 'abs(x−3)', 'x+10%', 'atan(x)−π', '−x^2', '(x+1)(x−1)', '3!+x', 'e^(−x)'])
      for (const x of ['0.5', '2', '7.25']) {
        const want = evaluate(s, { angle: 'rad', functions: SCIENTIFIC, vars: { x: D(x) } }).toNumber();
        expect(f(s)(Number(x)), `${s} at ${x}`).toBeCloseTo(want, 9);
      }
  });
  it('accepts "y =" and "f(x) ="', () => {
    expect(f('y = 2x')(3)).toBe(6);
    expect(f('f(x)=x^2')(3)).toBe(9);
  });
  it('undefined values are gaps', () => {
    for (const [s, x] of [['1÷x', 0], ['√(x)', -1], ['ln(x)', 0], ['x^x', 0], ['asin(x)', 2], ['x!', 2.5]] as const) expect(f(s)(x), s).toBeNaN();
  });
  it('is exact at quarter turns', () => {
    expect([f('sin(x)', 'deg')(180), f('cos(x)', 'deg')(90), f('sin(x)')(Math.PI)]).toEqual([0, 0, 0]);
    expect(f('tan(x)', 'deg')(90)).toBeNaN();
  });
  it('refuses unknown names and code', () => {
    for (const s of ['y+1', 'alert(1)', 'x=>1', 'constructor', 'x;1']) expect(() => f(s), s).toThrow();
  });
});

describe('sample', () => {
  it('breaks at asymptotes and steps, never across them', () => {
    expect(sample(f('1÷x'), -10, 10, 20)).toHaveLength(2);
    // tan has poles at ±π/2, ±3π/2, ±5π/2 inside −9…9
    expect(sample(f('tan(x)'), -9, 9, 20)).toHaveLength(7);
    expect(sample(f('1÷(x−1.2345)'), -10, 10, 20)).toHaveLength(2);
    expect(sample(f('abs(x)÷x'), -3, 3, 6)).toHaveLength(2);
  });
  it('keeps steep but connected curves whole', () => {
    for (const s of ['x^9', 'e^(5x)', '1000x', 'atan(1000x)', 'sin(20x)×50']) expect(sample(f(s), -3, 3, 4), s).toHaveLength(1);
  });
  it('starts exactly where the function starts', () => {
    const [piece] = sample(f('√(x)'), -4.123, 9, 10);
    expect(piece![0]!.x).toBeCloseTo(0, 9);
    const [log] = sample(f('√(4−x^2)'), -3.01, 3.02, 6);
    expect([log![0]!.x, log!.at(-1)!.x].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([-2, 2]);
  });
});

describe('points of interest', () => {
  it('finds roots', () => {
    expect(roots(f('x^2−2x−3'), -10, 10)).toEqual([-1, 3]);
    close(roots(f('x^2−2'), -10, 10), [-Math.SQRT2, Math.SQRT2]);
    close(roots(f('sin(x)'), -4, 4), [-Math.PI, 0, Math.PI]);
    expect(roots(f('sin(x)', 'deg'), -200, 200)).toEqual([-180, 0, 180]);
    expect(roots(f('(x−2)^2'), -10, 10)).toEqual([2]);
    expect(roots(f('√(x)'), -1, 5)).toEqual([0]);
    expect(roots(f('0.001x−0.002'), -10, 10)).toEqual([2]);
  });
  it('an asymptote is not a root', () => {
    for (const s of ['1÷x', '1÷(x−1.7)', 'e^x', 'x^2+1', '5']) expect(roots(f(s), -10, 10), s).toEqual([]);
    close(roots(f('tan(x)'), -4, 4), [-Math.PI, 0, Math.PI]);
  });
  it('zero everywhere has no list of roots', () => expect(roots(f('0x'), -10, 10)).toEqual([]));
  it('finds minimum and maximum', () => {
    expect(extrema(f('x^2−2x−3'), -10, 10)).toEqual([{ x: 1, y: -4, kind: 'min' }]);
    // x³ − 3x: maximum 2 at −1, minimum −2 at 1
    expect(extrema(f('x^3−3x'), -10, 10)).toEqual([{ x: -1, y: 2, kind: 'max' }, { x: 1, y: -2, kind: 'min' }]);
    expect(extrema(f('abs(x−1.5)'), -10, 10)).toEqual([{ x: 1.5, y: 0, kind: 'min' }]);
    for (const s of ['1÷x', 'tan(x)', '2x+1', '5', 'x^3', 'e^x']) expect(extrema(f(s), -10, 10), s).toEqual([]);
  });
  it('finds intersections', () => {
    expect(intersections(f('x^2'), f('x+2'), -10, 10)).toEqual([{ x: -1, y: 1 }, { x: 2, y: 4 }]);
    expect(intersections(f('x^2'), f('x^2'), -10, 10)).toEqual([]);
    expect(intersections(f('x^2'), f('0'), -10, 10)).toEqual([{ x: 0, y: 0 }]);
  });
  it('only looks inside the visible range', () => expect(roots(f('x^2−2x−3'), 0, 10)).toEqual([3]));
});

it('grid lines are round numbers', () => {
  expect(ticks(-10, 10, 10)).toEqual([-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10]);
  expect(ticks(0, 0.35, 4)).toEqual([0, 0.1, 0.2, 0.3]);
});
