import { D, type Decimal } from './decimal.ts';
import { fail, type EvalOptions } from './expr.ts';
import { asin, acos, atan, cos, PI, sin, toDegrees, toRadians } from './trig.ts';

/** Functions and constants of the scientific calculator. */
const E = D('2.71828182845904523536028747135266249775724709369995957496697');
const LN10 = D(10).ln();
const CONSTANTS: Record<string, Decimal> = { π: PI, pi: PI, e: E };

/** Removes the noise of the series: sin(π) is 0 and asin(0.5) is exactly 30 degrees. */
const clean = (v: Decimal) => (v.abs().lt('1e-30') ? D(0) : v.toSignificantDigits(30));

const EXACT_SIN: Record<string, string> = { 0: '0', 30: '0.5', 90: '1', 150: '0.5', 180: '0', 210: '-0.5', 270: '-1', 330: '-0.5' };
const EXACT_TAN: Record<string, string> = { 0: '0', 45: '1', 135: '-1', 180: '0', 225: '1', 315: '-1' };
const turn = (degrees: Decimal) => {
  const m = degrees.mod(360);
  return m.isNegative() ? m.plus(360) : m;
};
const sinDeg = (m: Decimal) => {
  const exact = EXACT_SIN[m.toString()];
  return exact === undefined ? clean(sin(toRadians(m))) : D(exact);
};

function trig(name: 'sin' | 'cos' | 'tan', x: Decimal, angle: EvalOptions['angle']): Decimal {
  // Beyond this the position inside one turn is no longer known accurately
  if (x.abs().gt('1e15')) fail('overflow');
  if (angle === 'rad') {
    if (name === 'sin') return clean(sin(x));
    if (name === 'cos') return clean(cos(x));
    const c = clean(cos(x));
    return c.isZero() ? fail('undefined') : clean(clean(sin(x)).div(c));
  }
  const m = turn(x);
  const cosine = () => sinDeg(turn(m.plus(90)));
  if (name === 'sin') return sinDeg(m);
  if (name === 'cos') return cosine();
  const exact = EXACT_TAN[m.toString()];
  if (exact !== undefined) return D(exact);
  const c = cosine();
  return c.isZero() ? fail('undefined') : clean(sinDeg(m).div(c));
}

function apply(name: string, x: Decimal, angle: EvalOptions['angle']): Decimal {
  switch (name) {
    case 'sin':
    case 'cos':
    case 'tan':
      return trig(name, x, angle);
    case 'asin':
    case 'acos':
    case 'atan': {
      if (name !== 'atan' && x.abs().gt(1)) fail('undefined');
      const r = { asin, acos, atan }[name](x);
      return clean(angle === 'deg' ? toDegrees(r) : r);
    }
    case 'ln':
      return x.lte(0) ? fail('undefined') : clean(x.ln());
    case 'log':
      return x.lte(0) ? fail('undefined') : clean(x.ln().div(LN10));
    case 'abs':
      return x.abs();
    case 'cbrt':
    case '∛':
      return x.isZero() ? x : clean(x.abs().pow(D(1).div(3)).times(x.isNegative() ? -1 : 1));
    default:
      return x.isNegative() && !x.isZero() ? fail('undefined') : x.sqrt();
  }
}

export const SCIENTIFIC: NonNullable<EvalOptions['functions']> = { constants: CONSTANTS, apply };
