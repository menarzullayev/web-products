import { describe, expect, it } from 'vitest';
import def from '../src/calcs/volume.ts';
import { calc, errors, near, val } from './helpers.ts';

// Expected values: worked by hand from the elementary solid formulas; π = 3.14159265358979...
describe('volume', () => {
  const check = (raw: Record<string, string>, volume: string, surface: string) => {
    const r = calc(def, raw);
    near(val(r, 'volume'), volume, 4);
    near(val(r, 'surface'), surface, 4);
  };
  it('box and cube', () => {
    check({ length: '2', width: '3', height: '4' }, '24', '52');
    check({ shape: 'cube', side: '3' }, '27', '54');
  });
  it('cylinder, cone and sphere', () => {
    check({ shape: 'cylinder', radius: '3', height: '5' }, '141.371669', '150.796447');
    // 3-4-5 cone: V = 12π, A = 24π
    check({ shape: 'cone', radius: '3', height: '4' }, '37.699112', '75.398224');
    // r = 3: V = 36π = A
    check({ shape: 'sphere', radius: '3' }, '113.097336', '113.097336');
  });
  it('rectangular pyramid and capsule', () => {
    // 6 × 6 base, height 4: slant height 5, so A = 36 + 4·15 = 96
    check({ shape: 'pyramid', length: '6', width: '6', height: '4' }, '48', '96');
    // cylinder (π·9·10) plus a sphere of radius 3 (36π) = 126π; area 60π + 36π
    check({ shape: 'capsule', radius: '3', middle: '10' }, '395.840674', '301.592895');
  });
  it('gives capacity in litres', () =>
    expect(String(val(calc(def, { shape: 'cube', side: '10' }), 'capacity'))).toBe('1'));
  // 231 in³ is the legal definition of the US gallon (3.785411784 L)
  it('takes inches', () => {
    const r = calc(def, { length: '11', width: '7', height: '3' }, { units: 'imperial' });
    expect(String(val(r, 'capacity'))).toBe('3.785411784');
    expect(String(val(r, 'volume'))).toBe('3785.411784');
  });
  it('rejects zero, negative and text', () => {
    expect(errors(def, { height: '0' })).toEqual({ height: 'positive' });
    expect(errors(def, { shape: 'sphere', radius: '-2' })).toEqual({ radius: 'positive' });
    expect(errors(def, { length: 'long' })).toEqual({ length: 'number' });
  });
});
