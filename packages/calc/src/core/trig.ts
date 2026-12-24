import { D, Decimal } from './decimal.ts';

/** Trigonometry on Decimals (radians), accurate to more than 25 digits. */
export const PI = D('3.14159265358979323846264338327950288419716939937510582097494');
const HALF_PI = PI.div(2);
const EPS = D('1e-38');

/** x - x^3/3! + x^5/5! ... (start = x) or 1 - x^2/2! + ... (start = 1) */
function series(start: Decimal, x2: Decimal, n: number): Decimal {
  let term = start;
  let sum = start;
  while (term.abs().gt(EPS)) {
    term = term.times(x2).neg().div(n * (n + 1));
    sum = sum.plus(term);
    n += 2;
  }
  return sum;
}
const reduce = (x: Decimal) => {
  const r = x.mod(PI.times(2));
  return r.abs().gt(PI) ? r.minus(PI.times(2).times(r.isNegative() ? -1 : 1)) : r;
};
export const sin = (x: Decimal) => {
  const r = reduce(x);
  return series(r, r.times(r), 2);
};
export const cos = (x: Decimal) => {
  const r = reduce(x);
  return series(D(1), r.times(r), 1);
};
export function atan(x: Decimal): Decimal {
  if (x.isNegative()) return atan(x.neg()).neg();
  if (x.gt(1)) return HALF_PI.minus(atan(D(1).div(x)));
  // Three halvings bring x below 0.13, where the series is short
  let r = x;
  for (let i = 0; i < 3; i++) r = r.div(r.times(r).plus(1).sqrt().plus(1));
  let term = r;
  let sum = r;
  const r2 = r.times(r);
  for (let n = 3; term.abs().gt(EPS); n += 2) {
    term = term.times(r2).neg();
    sum = sum.plus(term.div(n));
  }
  return sum.times(8);
}
/** -1 <= x <= 1 */
export const asin = (x: Decimal) => (x.abs().eq(1) ? HALF_PI.times(x) : atan(x.div(new Decimal(1).minus(x.times(x)).sqrt())));
export const acos = (x: Decimal) => HALF_PI.minus(asin(x));

export const toRadians = (degrees: Decimal) => degrees.times(PI).div(180);
export const toDegrees = (radians: Decimal) => radians.times(180).div(PI);
