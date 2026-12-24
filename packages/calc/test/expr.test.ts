import { SCIENTIFIC } from '../src/core/functions.ts';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/core/expr.ts';
import { CalcError, D } from '../src/core/index.ts';

const deg = (s: string) => evaluate(s, { angle: 'deg', functions: SCIENTIFIC }).toString();
const rad = (s: string) => evaluate(s, { angle: 'rad', functions: SCIENTIFIC }).toString();
const fails = (s: string, functions = true, angle: 'deg' | 'rad' = 'deg') => {
  try {
    evaluate(s, { angle, functions: functions ? SCIENTIFIC : undefined });
  } catch (e) {
    if (e instanceof CalcError) return e.key;
    throw e;
  }
  return 'no error';
};
const each = (f: (s: string) => string, cases: [string, string][]) => {
  for (const [s, v] of cases) expect(f(s), s).toBe(v);
};

// Expected values: school arithmetic and the standard table of exact trigonometric values.
describe('arithmetic', () => {
  it('follows the order of operations', () =>
    each(deg, [
      ['2+3×4', '14'], ['2+3*4', '14'], ['(2+3)×4', '20'], ['10−4−3', '3'], ['10-4-3', '3'], ['100÷10÷5', '2'], ['7/2', '3.5'],
      ['-3^2', '-9'], ['(-3)^2', '9'], ['2^-1', '0.5'], ['2^3^2', '512'], ['--5', '5'], ['+5', '5'], ['2×-3', '-6'], [' 1 + 1 ', '2'], ['.5+5.', '5.5'],
    ]));
  it('is exact in decimal', () => each(deg, [['0.1+0.2', '0.3'], ['0.1×0.1', '0.01'], ['1÷3×3−1', '0'], ['123456789×987654321', '121932631112635269']]));
  it('reads scientific input', () => each(deg, [['1.5×10^20', '150000000000000000000'], ['2×10^-3', '0.002']]));
  it('multiplies implicitly', () =>
    each(deg, [['2(3+4)', '14'], ['(1+2)(3)', '9'], ['(1+2)3', '9'], ['2sin(30)', '1'], ['2√(9)', '6']]));
  it('reads constants', () => {
    expect(deg('2π').slice(0, 17)).toBe('6.283185307179586');
    expect(deg('2pi')).toBe(deg('2π'));
    expect(deg('e').slice(0, 17)).toBe('2.718281828459045');
  });
  it('accepts missing closing brackets only', () => {
    each(deg, [['2×(3+4', '14'], ['√(16', '4'], ['((2', '2']]);
    for (const s of ['2)', '(1))', ')', '()', '2 3', '1.2.3', '2+×3', 'x', '5a', 'sin30', '√9']) expect(fails(s), s).toBe('syntax');
  });
  it('handles percent', () =>
    each(deg, [
      ['50+10%', '55'], ['50-10%', '45'], ['50−10%', '45'], ['10%', '0.1'], ['200×10%', '20'], ['200÷10%', '2000'],
      ['50+10%×2', '50.2'], ['50+(10%)', '50.1'], ['100+10%+10%', '121'], ['50%+1', '1.5'], ['100+10%', '110'], ['100-10%', '90'], ['100*10%', '10'], ['100/10%', '1000'], ['100+(+10%)', '100.1'], ['50++10%', '50.1'],
    ]));
  it('reports unfinished input', () => {
    for (const s of ['', '7+', '7×', '(', '2×(', '-', '2^', 'sin', 'sin(', '.', '7+.', '1÷0+']) expect(fails(s), s).toBe('incomplete');
  });
});

describe('functions', () => {
  it('gives exact values in degrees', () =>
    each(deg, [
      ['sin(180)', '0'], ['sin(30)', '0.5'], ['sin(-30)', '-0.5'], ['sin(750)', '0.5'], ['cos(60)', '0.5'], ['cos(90)', '0'], ['cos(180)', '-1'],
      ['tan(45)', '1'], ['tan(135)', '-1'], ['tan(180)', '0'], ['sin(360×10^9+30)', '0.5'], ['asin(0.5)', '30'], ['acos(0.5)', '60'], ['atan(1)', '45'], ['asin(1)', '90'],
    ]));
  it('works in radians', () =>
    each(rad, [['sin(π)', '0'], ['sin(2π)', '0'], ['cos(π)', '-1'], ['cos(π÷2)', '0'], ['tan(π)', '0'], ['tan(π÷4)', '1']]));
  // OEIS A049469 sin(1), A002194 sqrt(3), A002162 ln 2, A019669 pi/2
  it('matches published digits', () => {
    expect(rad('sin(1)').slice(0, 27)).toBe('0.8414709848078965066525023');
    expect(deg('tan(60)').slice(0, 27)).toBe('1.7320508075688772935274463');
    expect(deg('ln(2)').slice(0, 27)).toBe('0.6931471805599453094172321');
    expect(rad('asin(1)').slice(0, 27)).toBe('1.5707963267948966192313216');
  });
  it('has logarithms, roots and absolute value', () =>
    each(deg, [['ln(1)', '0'], ['ln(e)', '1'], ['log(1000)', '3'], ['abs(-4.5)', '4.5'], ['√(16)^2', '16'], ['sqrt(2.25)', '1.5'], ['16^0.5', '4']]));
  it('has cube roots, also of negative numbers', () => each(deg, [['∛(27)', '3'], ['∛(-8)', '-2'], ['cbrt(0)', '0'], ['∛(0.001)', '0.1']]));
  it('reads names only where they are given', () => {
    const o = { angle: 'deg', functions: SCIENTIFIC, vars: { ans: D(12) } } as const;
    expect(evaluate('ans÷4', o).toString()).toBe('3');
    expect(evaluate('2ans+10%', o).toString()).toBe('26.4');
    expect(evaluate('ans^2', o).toString()).toBe('144');
    for (const s of ['ans', '2x', 'ans+1']) expect(fails(s), s).toBe('syntax');
  });
  it('is undefined outside the domain', () => {
    for (const s of ['tan(90)', 'tan(270)', 'ln(0)', 'ln(-1)', 'log(0)', '√(-1)', 'asin(2)', 'acos(-1.1)', '0^0', '(-8)^(1÷3)']) expect(fails(s), s).toBe('undefined');
    expect(fails('tan(π÷2)', true, 'rad')).toBe('undefined');
  });
  it('is off without functions', () => {
    for (const s of ['sin(1)', 'π', 'e', '√(4)', '2pi']) expect(fails(s, false), s).toBe('syntax');
  });
});

describe('factorial, zero and size', () => {
  it('computes factorials', () => {
    each(deg, [['0!', '1'], ['5!', '120'], ['-3!', '-6'], ['2^3!', '64'], ['3!!', '720']]);
    // 170! as usually published (double precision), then against an exact integer product
    expect(D(deg('170!')).toSignificantDigits(14).eq(D('7.257415615307994e306').toSignificantDigits(14))).toBe(true);
    let exact = 1n;
    for (let i = 2n; i <= 170n; i++) exact *= i;
    expect(D(deg('170!')).toSignificantDigits(30).eq(D(exact.toString()).toSignificantDigits(30))).toBe(true);
    for (const s of ['171!', '2.5!', '(-1)!']) expect(fails(s), s).toBe('factorial');
  });
  it('refuses division by zero', () => {
    for (const s of ['1÷0', '0÷0', '5/(2−2)', '0^-1', '1÷sin(180)']) expect(fails(s), s).toBe('divzero');
  });
  it('bounds the work', () => {
    const start = performance.now();
    for (const s of ['9^9^9', '1.0000001^(10^12)', '10^10000', '10^9999×10', '2^10^20', 'sin(10^30)']) expect(fails(s), s).toBe('overflow');
    each(deg, [['0.5^(10^12)', '0'], ['1^(10^30)', '1'], ['(-1)^(10^15+1)', '-1']]);
    deg('9'.repeat(400) + '^0.5');
    expect(performance.now() - start).toBeLessThan(2000);
    expect(fails('1+'.repeat(250) + '1')).toBe('syntax');
    expect(deg('1+'.repeat(249) + '1')).toBe('250');
    expect(deg('('.repeat(99) + '1')).toBe('1');
    for (const s of ['('.repeat(100) + '1', '-'.repeat(400) + '1', '2^'.repeat(150) + '2']) expect(fails(s)).toBe('syntax');
  });
});

/** A second, independent evaluator: exact fractions of BigInts, built together with the text. */
type Q = [bigint, bigint];
function random(seed: number) {
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  function expr(depth: number): [string, Q] {
    let [text, total] = product(depth);
    for (let i = next(4); i > 0; i--) {
      const [t, v] = product(depth);
      const minus = next(2) === 1;
      text += (minus ? '−' : '+') + t;
      total = [total[0] * v[1] + (minus ? -1n : 1n) * v[0] * total[1], total[1] * v[1]];
    }
    return [text, total];
  }
  function product(depth: number): [string, Q] {
    let [text, total] = factor(depth);
    for (let i = next(3); i > 0; i--) {
      const [t, v] = factor(depth);
      const divide = next(2) === 1 && v[0] !== 0n;
      text += (divide ? '÷' : '×') + t;
      total = divide ? [total[0] * v[1], total[1] * v[0]] : [total[0] * v[0], total[1] * v[1]];
    }
    return [text, total];
  }
  function factor(depth: number): [string, Q] {
    if (depth < 3 && next(4) === 0) {
      const [t, v] = expr(depth + 1);
      return [`(${t})`, v];
    }
    const n = next(10000);
    return [`${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`, [BigInt(n), 100n]];
  }
  return expr(0);
}

describe('long expressions', () => {
  it('agrees with exact fractions', () => {
    let checked = 0;
    for (let seed = 1; checked < 200; seed++) {
      const [text, [n, d]] = random(seed * 7919);
      if (text.length > 500) continue;
      checked++;
      const want = D(n.toString()).div(d.toString());
      const got = evaluate(text, { angle: 'deg' });
      expect(got.minus(want).abs().lte(want.abs().times('1e-28').plus('1e-28')), text).toBe(true);
    }
  });
});
