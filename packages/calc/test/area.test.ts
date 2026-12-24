import { describe, expect, it } from 'vitest';
import def from '../src/calcs/area.ts';
import { calc, errors, near, val } from './helpers.ts';

const area = (raw: Record<string, string>) => val(calc(def, raw), 'area');

// Expected values: worked by hand from the elementary area formulas; π = 3.14159265358979...
describe('area', () => {
  it('rectangle and square', () => {
    const r = calc(def, { length: '12', width: '7.5' });
    expect([val(r, 'area'), val(r, 'perimeter')].map(String)).toEqual(['90', '39']);
    const q = calc(def, { shape: 'square', side: '2.5' });
    expect([val(q, 'area'), val(q, 'perimeter')].map(String)).toEqual(['6.25', '10']);
  });
  it('triangle, parallelogram and trapezoid', () => {
    expect(String(area({ shape: 'triangle', base: '10', height: '7' }))).toBe('35');
    expect(String(area({ shape: 'parallelogram', base: '10', height: '7' }))).toBe('70');
    expect(String(area({ shape: 'trapezoid', baseA: '10', baseB: '6', height: '4' }))).toBe('32');
  });
  it('circle of radius 10', () => {
    const r = calc(def, { shape: 'circle', radius: '10' });
    near(val(r, 'area'), '314.159265');
    near(val(r, 'circumference'), '62.831853');
  });
  it('ellipse and sector', () => {
    near(area({ shape: 'ellipse', axisA: '4', axisB: '2' }), '25.132741');
    const r = calc(def, { shape: 'sector', radius: '6', angle: '60' });
    near(val(r, 'area'), '18.849556');
    near(val(r, 'arc'), '6.283185');
  });
  // 10 ft × 12 ft = 120 ft² = 120 × 0.09290304 m² (exact definition of the foot)
  it('takes feet and keeps square metres inside', () =>
    expect(String(val(calc(def, { length: '10', width: '12' }, { units: 'imperial' }), 'area'))).toBe('11.1483648'));
  it('rejects zero, negative and more than a full turn', () => {
    expect(errors(def, { length: '0' })).toEqual({ length: 'positive' });
    expect(errors(def, { shape: 'circle', radius: '-1' })).toEqual({ radius: 'positive' });
    expect(errors(def, { shape: 'sector', angle: '361' })).toEqual({ angle: 'max' });
    expect(errors(def, { width: 'wide' })).toEqual({ width: 'number' });
  });
  it('ignores fields of other shapes', () => expect(String(area({ shape: 'square', length: 'x' }))).toBe('16'));
});
