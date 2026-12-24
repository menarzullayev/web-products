import { describe, expect, it } from 'vitest';
import { addMonths, D, daysInMonth, defaultRaw, defineCalc, parseDate, reformat, run, switchUnits, toDays, weekday } from '../src/index.ts';

const def = defineCalc<any>({
  id: 'x', category: 'health', usesUnits: true,
  fields: [
    { id: 'h', kind: 'number', default: '180', unit: { metric: 'cm', imperial: 'ft+in' }, above: '0' },
    { id: 'w', kind: 'number', default: '70', unit: { metric: 'kg', imperial: 'lb' }, above: '0' },
    { id: 'c', kind: 'number', default: '7.5', unit: { metric: 'L/100km', imperial: 'mpg (US)' }, above: '0' },
    { id: 'm', kind: 'number', default: '100', money: true },
  ],
  compute: (i) => ({ main: { key: 'r', kind: 'number', v: i.h } }),
});
const metric = { format: 'point', units: 'metric' } as const;
const imperial = { format: 'point', units: 'imperial' } as const;

describe('units', () => {
  const raw = defaultRaw(def, { ...metric, todayIso: '2026-01-01', moneyScale: 100 });
  it('scales money defaults only', () => expect([raw.m, raw.w]).toEqual(['10000', '70']));
  it('converts typed values and comes back unchanged', () => {
    const us = switchUnits(def, raw, metric, 'imperial');
    expect(us).toMatchObject({ h: '5', h_in: '10.87', w: '154.324', c: '31.3619', m: '10000' });
    expect(switchUnits(def, us, imperial, 'metric')).toMatchObject({ w: '70', c: '7.5', m: '10000' });
  });
  it('accepts 12 or more inches', () => {
    const out = run(def, { ...raw, h: '5', h_in: '14', w: '150', c: '30' }, imperial);
    expect(out.ok && out.input.h.toString()).toBe(D(74).times('2.54').toString());
  });
  it('a zero reciprocal unit is an error, not a crash', () => {
    const out = run(def, { ...raw, c: '0' }, imperial);
    expect(!out.ok && out.errors).toEqual({ c: 'positive' });
  });
});

describe('run', () => {
  const raw = defaultRaw(def, { ...metric, todayIso: '2026-01-01' });
  it('an empty box is not an error', () => expect(run(def, { ...raw, w: '' }, metric)).toEqual({ ok: false, errors: {}, empty: true }));
  it('reports out-of-range values', () => {
    const out = run(def, { ...raw, w: '0', h: '1e200' }, metric);
    expect(!out.ok && out.errors).toEqual({ w: 'positive', h: 'overflow' });
  });
  it('reformats typed numbers without changing them', () => {
    const comma = reformat(def, { ...raw, w: '70.25' }, 'point', 'comma');
    expect(comma.w).toBe('70,25');
    expect(reformat(def, comma, 'comma', 'point').w).toBe('70.25');
  });
});

describe('dates', () => {
  it('rejects impossible dates', () => {
    expect(parseDate('2025-02-29')).toBeNull();
    expect(parseDate('2024-02-29')).toEqual({ y: 2024, m: 2, d: 29 });
    expect(parseDate('2024-13-01')).toBeNull();
  });
  it('knows real month lengths', () => {
    expect([daysInMonth(1900, 2), daysInMonth(2000, 2), daysInMonth(2026, 4)]).toEqual([28, 29, 30]);
    expect(addMonths({ y: 2026, m: 1, d: 31 }, 1)).toEqual({ y: 2026, m: 2, d: 28 });
    expect(addMonths({ y: 2026, m: 1, d: 31 }, -2)).toEqual({ y: 2025, m: 11, d: 30 });
  });
  it('counts days and weekdays', () => {
    expect(toDays({ y: 2000, m: 1, d: 1 })).toBe(10957);
    expect(weekday({ y: 2026, m: 12, d: 24 })).toBe(4);
    expect(weekday({ y: 1969, m: 7, d: 20 })).toBe(0);
  });
});

it('changing the number format leaves missing values missing', () => {
  const keypad = defineCalc<any>({ id: 'k', category: 'math', fields: [{ id: 'e', kind: 'expr', default: '1.5+1' }], compute: () => ({ main: { key: 'r', kind: 'number', v: D(1) } }) });
  expect(reformat(keypad, {}, 'point', 'comma')).toEqual({});
  expect(defaultRaw(keypad, { units: 'metric', format: 'comma', todayIso: '2026-01-01' })).toEqual({ e: '1,5+1' });
});
