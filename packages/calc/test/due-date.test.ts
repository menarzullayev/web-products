import { describe, expect, it } from 'vitest';
import def from '../src/calcs/due-date.ts';
import { toIso } from '../src/index.ts';
import { calc, errors, val } from './helpers.ts';

// Sources: Naegele's rule (280 days from the last period; 1 January gives 8 October) and
// ACOG Committee Opinion 700 (IVF: day-5 transfer + 261 days, day-3 transfer + 263 days). Other dates counted on a calendar.
describe('due-date', () => {
  const dates = (r: ReturnType<typeof calc>, ...keys: string[]) => keys.map((k) => toIso(val(r, k)));
  it('adds 280 days to the last period', () => {
    const r = calc(def, { lmp: '2026-01-01' });
    expect(dates(r, 'due', 'conceived')).toEqual(['2026-10-08', '2026-01-15']);
    // 13w6d, 27w6d and 37w0d are days 97, 195 and 259
    expect(dates(r, 'trimester1', 'trimester2', 'term')).toEqual(['2026-04-08', '2026-07-15', '2026-09-17']);
  });
  it('counts a leap day and crosses a year end', () => {
    expect(dates(calc(def, { lmp: '2028-01-01' }), 'due')).toEqual(['2028-10-07']);
    expect(dates(calc(def, { lmp: '2026-04-01' }), 'due')).toEqual(['2027-01-06']);
  });
  it('shifts with the cycle length', () => {
    expect(dates(calc(def, { lmp: '2026-01-01', cycle: '35' }), 'due', 'conceived')).toEqual(['2026-10-15', '2026-01-22']);
    expect(dates(calc(def, { lmp: '2026-01-01', cycle: '21' }), 'due', 'term')).toEqual(['2026-10-01', '2026-09-10']);
  });
  it('adds 266 days to conception', () => {
    const r = calc(def, { mode: 'conception', conception: '2026-01-15' });
    expect(dates(r, 'due')).toEqual(['2026-10-08']);
    expect(r.more?.map((o) => o.key)).toEqual(['trimester1', 'trimester2', 'term']);
  });
  it('dates an embryo transfer', () => {
    expect(dates(calc(def, { mode: 'ivf', transfer: '2026-01-20', embryo: '5' }), 'due', 'conceived')).toEqual(['2026-10-08', '2026-01-15']);
    expect(dates(calc(def, { mode: 'ivf', transfer: '2026-01-18', embryo: '3' }), 'due', 'conceived')).toEqual(['2026-10-08', '2026-01-15']);
  });
  it('shows the weekday and rejects bad input', () => {
    expect(calc(def).main).toMatchObject({ kind: 'date', weekday: true });
    expect(errors(def, { lmp: '2026-02-29' })).toEqual({ lmp: 'date' });
    expect(errors(def, { cycle: '19' })).toEqual({ cycle: 'min' });
    expect(errors(def, { cycle: '46' })).toEqual({ cycle: 'max' });
    expect(errors(def, { cycle: '28.5' })).toEqual({ cycle: 'integer' });
  });
});
