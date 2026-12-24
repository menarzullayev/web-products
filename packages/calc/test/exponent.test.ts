import { describe, expect, it } from 'vitest';
import def from '../src/calcs/exponent.ts';
import { calc, errors, near, val } from './helpers.ts';

const power = (base: string, exp: string) => val(calc(def, { base, exp }), 'result').toString();
const root = (x: string, degree: string) => val(calc(def, { mode: 'root', x, degree }), 'result');
const log = (arg: string, logBase: string) => val(calc(def, { mode: 'log', arg, logBase }), 'result');

describe('exponent', () => {
  // Powers of two, and the compound interest factor (1.05)^10 from annuity tables
  it('raises to a power', () => {
    expect(power('2', '10')).toBe('1024');
    expect(power('1.05', '10')).toBe('1.62889462677744140625');
    expect(power('2', '-3')).toBe('0.125');
    expect(power('-2', '3')).toBe('-8');
    expect(power('9', '0.5')).toBe('3');
    expect(power('5', '0')).toBe('1');
    expect(power('0', '2')).toBe('0');
  });
  it('takes roots exactly when they are exact', () => {
    expect(root('27', '3').toString()).toBe('3');
    expect(root('-27', '3').toString()).toBe('-3');
    expect(root('1024', '10').toString()).toBe('2');
    expect(root('0', '2').toString()).toBe('0');
    near(root('2', '2'), '1.414214'); // OEIS A002193
    expect(root('2', '2').toFixed(20)).toBe('1.41421356237309504880');
  });
  it('takes logarithms', () => {
    expect(log('8', '2').toString()).toBe('3');
    expect(log('1000', '10').toString()).toBe('3');
    expect(log('8', '4').toString()).toBe('1.5');
    expect(log('1', '7').toString()).toBe('0');
    expect(log('2', '10').toFixed(20)).toBe('0.30102999566398119521'); // OEIS A007524
  });
  it('knows what is undefined', () => {
    expect(errors(def, { base: '0', exp: '0' })).toEqual({ exp: 'undefined' });
    expect(errors(def, { base: '0', exp: '-1' })).toEqual({ base: 'divzero' });
    expect(errors(def, { base: '-8', exp: '0.5' })).toEqual({ exp: 'undefined' });
    expect(errors(def, { mode: 'root', x: '-4', degree: '2' })).toEqual({ x: 'undefined' });
    expect(errors(def, { mode: 'log', logBase: '1' })).toEqual({ logBase: 'baseOne' });
    expect(errors(def, { mode: 'log', arg: '0' })).toEqual({ arg: 'positive' });
    expect(errors(def, { mode: 'log', logBase: '-2' })).toEqual({ logBase: 'positive' });
  });
  it('limits what could hang or overflow', () => {
    expect(errors(def, { exp: '100001' })).toEqual({ exp: 'max' });
    expect(errors(def, { exp: '-100001' })).toEqual({ exp: 'min' });
    expect(errors(def, { base: '1e100', exp: '100000' })).toEqual({ exp: 'overflow' });
    expect(errors(def, { base: '1e100', exp: '99999.5' })).toEqual({ exp: 'overflow' });
    expect(errors(def, { mode: 'root', degree: '0' })).toEqual({ degree: 'min' });
    expect(errors(def, { mode: 'root', degree: '2.5' })).toEqual({ degree: 'integer' });
    expect(errors(def, { mode: 'root', degree: '1001' })).toEqual({ degree: 'max' });
  });
});
