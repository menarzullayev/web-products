import { describe, expect, it } from 'vitest';
import def, { UNIT_TYPES, unitsOf } from '../src/calcs/unit-converter.ts';
import { D } from '../src/index.ts';
import { calc, errors, near, val } from './helpers.ts';

const convert = (type: string, value: string, from: string, to: string) =>
  val(calc(def, { type, value, [`${type}From`]: from, [`${type}To`]: to }), 'result');

// Expected values: NIST Special Publication 811, appendix B, and NIST Handbook 44, appendix C.
describe('unit-converter', () => {
  it('matches the NIST factors', () => {
    const cases: [string, string, string, string, number][] = [
      ['length', 'in', 'cm', '2.54', 10],
      ['length', 'mi', 'km', '1.609344', 10],
      ['mass', 'lb', 'kg', '0.45359237', 10],
      ['mass', 'oz', 'g', '28.34952', 5],
      ['volume', 'galUS', 'l', '3.785412', 6],
      ['volume', 'galUK', 'l', '4.54609', 10],
      ['volume', 'galUK', 'galUS', '1.20095', 5],
      ['volume', 'flozUS', 'ml', '29.57353', 5],
      ['volume', 'ptUK', 'l', '0.5682613', 7],
      ['volume', 'cupUS', 'ml', '236.5882', 4],
      ['volume', 'tbspUS', 'tspUS', '3', 10],
      ['area', 'ac', 'm2', '4046.856', 3],
      ['speed', 'knot', 'mps', '0.5144444', 7],
      ['speed', 'mph', 'mps', '0.44704', 10],
      ['time', 'week', 'h', '168', 10],
      ['data', 'GiB', 'byte', '1073741824', 0],
      ['data', 'byte', 'bit', '8', 10],
      ['pressure', 'psi', 'kpa', '6.894757', 6],
      ['pressure', 'atm', 'mmhg', '760', 2],
      ['pressure', 'inhg', 'pa', '3386.389', 3],
      ['energy', 'btu', 'j', '1055.056', 3],
      ['energy', 'ftlb', 'j', '1.355818', 6],
      ['energy', 'kwh', 'mj', '3.6', 10],
    ];
    for (const [type, from, to, expected, places] of cases) near(convert(type, '1', from, to), expected, places);
  });
  it('converts temperatures', () => {
    expect(convert('temperature', '100', 'c', 'f').toString()).toBe('212');
    expect(convert('temperature', '-40', 'f', 'c').toString()).toBe('-40');
    expect(convert('temperature', '0', 'c', 'k').toString()).toBe('273.15');
    expect(convert('temperature', '-273.15', 'c', 'k').toString()).toBe('0');
    expect(convert('temperature', '-459.67', 'f', 'k').toString()).toBe('0');
  });
  it('rejects temperatures below absolute zero', () => {
    for (const [from, value] of [['c', '-273.16'], ['f', '-459.68'], ['k', '-0.01']])
      expect(errors(def, { type: 'temperature', temperatureFrom: from!, value: value! })).toEqual({ value: 'absoluteZero' });
  });
  it('returns to the start on every round trip', () => {
    for (const type of UNIT_TYPES)
      for (const from of unitsOf(type))
        for (const to of unitsOf(type)) near(convert(type, convert(type, '12.5', from, to).toFixed(), to, from), '12.5', 15);
  });
  it('shows the size of one unit', () => near(val(calc(def), 'one'), D(1).div('0.3048').toString(), 9));
  it('allows negative values only for temperature', () => {
    expect(errors(def, { value: '-1' })).toEqual({ value: 'negative' });
    expect(val(calc(def, { value: '0' }), 'result').toString()).toBe('0');
  });
  it('rejects text', () => expect(errors(def, { value: 'ten' })).toEqual({ value: 'number' }));
});
