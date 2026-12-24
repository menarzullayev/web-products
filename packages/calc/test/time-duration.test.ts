import { describe, expect, it } from 'vitest';
import def from '../src/calcs/time-duration.ts';
import { calc, errors, val } from './helpers.ts';

const parts = (raw: Record<string, string> = {}) =>
  Object.fromEntries(Object.entries(val(calc(def, raw), 'result')).map(([k, v]) => [k, Number(String(v))]));
const sum = (op: string, h: string) => ({ mode: 'sum', 'rows.n': '2', 'rows.0.h': '1', 'rows.0.m': '', 'rows.1.op': op, 'rows.1.h': h, 'rows.1.m': '', 'rows.1.s': '' });

// Expected values: clock arithmetic by hand, 60 minutes to the hour.
describe('time-duration', () => {
  it('subtracts the break from the time between', () => {
    const r = calc(def);
    expect(parts()).toEqual({ hour: 8 });
    expect([val(r, 'decimal'), val(r, 'minutes'), val(r, 'seconds')].map(String)).toEqual(['8', '480', '28800']);
  });
  it('goes over midnight', () => {
    expect(parts({ start: '22:00', end: '06:15', break: '' })).toEqual({ hour: 8, minute: 15 });
    expect(calc(def, { start: '22:00', end: '06:15' }).notes).toEqual(['overnight']);
  });
  it('is zero for equal times', () => expect(parts({ end: '09:00', break: '' })).toEqual({ second: 0 }));
  it('rejects a long break and a bad time', () => {
    expect(errors(def, { break: '511' })).toEqual({ break: 'break' });
    expect(errors(def, { start: '24:00' })).toEqual({ start: 'time' });
  });
  it('adds rows with blank cells', () => expect(parts({ mode: 'sum' })).toEqual({ hour: 4, minute: 15, second: 20 }));
  it('shows a negative total as absolute values with a note', () => {
    expect(parts(sum('sub', '3'))).toEqual({ hour: 2 });
    expect(calc(def, sum('sub', '3')).notes).toEqual(['negative']);
    expect(errors(def, sum('add', '-1'))).toEqual({ 'rows.1.h': 'negative' });
  });
  it('converts decimal hours', () => {
    expect(parts({ mode: 'convert' })).toEqual({ hour: 7, minute: 45 });
    expect(parts({ mode: 'convert', hours: '2.51' })).toEqual({ hour: 2, minute: 30, second: 36 });
  });
});
