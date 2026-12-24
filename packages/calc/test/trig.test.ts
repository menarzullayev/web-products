import { expect, it } from 'vitest';
import { acos, asin, atan, cos, PI, sin } from '../src/core/trig.ts';
import { D } from '../src/index.ts';

// Reference digits: OEIS A049469 (sin 1), A049470 (cos 1), A003881 (pi/4), A019669 (pi/2)
it('matches published digits', () => {
  expect(sin(D(1)).toFixed(28)).toBe('0.8414709848078965066525023216');
  expect(cos(D(1)).toFixed(28)).toBe('0.5403023058681397174009366074');
  expect(atan(D(1)).toFixed(28)).toBe('0.7853981633974483096156608458');
  expect(asin(D(1)).toFixed(28)).toBe('1.5707963267948966192313216916');
});
it('agrees with Math for many angles', () => {
  for (let x = -20; x <= 20; x += 0.37) {
    expect(sin(D(x)).toNumber()).toBeCloseTo(Math.sin(x), 13);
    expect(cos(D(x)).toNumber()).toBeCloseTo(Math.cos(x), 13);
    expect(atan(D(x)).toNumber()).toBeCloseTo(Math.atan(x), 13);
  }
  for (let x = -1; x <= 1; x += 0.125) {
    expect(asin(D(x)).toNumber()).toBeCloseTo(Math.asin(x), 13);
    expect(acos(D(x)).toNumber()).toBeCloseTo(Math.acos(x), 13);
  }
  expect(sin(PI.times(1000)).abs().lt('1e-30')).toBe(true);
});
