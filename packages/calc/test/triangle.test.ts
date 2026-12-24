import { describe, expect, it } from 'vitest';
import def from '../src/calcs/triangle.ts';
import { calc, errors, near, val } from './helpers.ts';

const s = (r: ReturnType<typeof calc>, ...keys: string[]) => keys.map((k) => val(r, k).toString());

describe('triangle', () => {
  // 3-4-5 is a right triangle with area 6; its acute angles are 36.8699° and 53.1301° (standard tables)
  it('solves 3-4-5 from three sides exactly', () => {
    const r = calc(def, { a: '3', b: '4', c: '5' });
    expect(s(r, 'area', 'gamma', 'perimeter')).toEqual(['6', '90', '12']);
    near(val(r, 'alpha'), '36.869898');
    near(val(r, 'beta'), '53.130102');
    expect(r.notes).toEqual(['rightTriangle']);
  });
  // 13-14-15 is the classic Heronian triangle with area 84
  it('uses Heron for 13-14-15', () => expect(s(calc(def, { a: '13', b: '14', c: '15' }), 'area')).toEqual(['84']));
  // Equilateral: area = √3/4 · a², every angle 60
  it('solves an equilateral triangle', () => {
    const r = calc(def, { a: '2', b: '2', c: '2' });
    near(val(r, 'area'), '1.7320508076');
    expect(s(r, 'alpha', 'beta', 'gamma')).toEqual(['60', '60', '60']);
    expect(r.notes).toEqual([]);
  });
  it('solves two sides and the angle between', () => {
    // ½·7·10·sin 30° = 17.5
    near(val(calc(def, { mode: 'sas', a: '7', b: '10', angleC: '30' }), 'area'), '17.5', 12);
    const r = calc(def, { mode: 'sas', a: '3', b: '4', angleC: '90' });
    expect(s(r, 'area', 'sideC', 'gamma')).toEqual(['6', '5', '90']);
    near(val(r, 'alpha'), '36.869898');
  });
  // 30-60-90 triangle: sides 1 : √3 : 2
  it('solves two angles and the side between', () => {
    const r = calc(def, { mode: 'asa', angleA: '30', angleB: '60', c: '10' });
    expect(s(r, 'sideA', 'gamma')).toEqual(['5', '90']);
    near(val(r, 'sideB'), '8.660254');
    near(val(r, 'area'), '21.650635');
  });
  it('solves a right triangle from its legs', () => {
    const r = calc(def, { mode: 'right', legA: '5', legB: '12' });
    expect(s(r, 'area', 'sideC', 'perimeter')).toEqual(['30', '13', '30']);
    near(val(r, 'alpha'), '22.619865');
  });
  it('keeps a very small angle usable', () =>
    near(val(calc(def, { mode: 'sas', a: '5', b: '5', angleC: '0.000001' }), 'alpha'), '89.9999995', 7));
  it('rejects sides that cannot close', () => {
    expect(errors(def, { a: '1', b: '2', c: '3' })).toEqual({ c: 'triangle' });
    expect(errors(def, { a: '10', b: '2', c: '3' })).toEqual({ a: 'triangle' });
  });
  it('rejects impossible angles and lengths', () => {
    expect(errors(def, { mode: 'sas', angleC: '180' })).toEqual({ angleC: 'angles' });
    expect(errors(def, { mode: 'asa', angleA: '120', angleB: '60' })).toEqual({ angleB: 'angles' });
    expect(errors(def, { mode: 'asa', angleA: '0' })).toEqual({ angleA: 'positive' });
    expect(errors(def, { a: '-3' })).toEqual({ a: 'positive' });
    expect(errors(def, { mode: 'right', legA: 'x' })).toEqual({ legA: 'number' });
  });
});
