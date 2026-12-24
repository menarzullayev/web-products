import { describe, expect, it } from 'vitest';
import percentage from '@wp/calc/calcs/percentage';
import gpa from '@wp/calc/calcs/gpa';
import { D } from '@wp/calc';
import { csvCell, toCsv } from '../src/calculator/actions.ts';
import { cleanSettings } from '../src/settings.ts';
import { decide } from '../src/site/trackers.ts';
import { cleanHistory, trimHistory, type HistoryEntry } from '../src/store.ts';
import { parseBackup } from '../src/transfer.ts';
import { valuesFor } from '../src/values.ts';
import { translator } from '../src/calculator/text.ts';

describe('CSV', () => {
  it.each([['=1+1', "'=1+1"], ['+7', "'+7"], ['@cmd', "'@cmd"], ['-2+3', "'-2+3"], ['-12.5', '-12.5'], ['a,b', '"a,b"'], ['say "hi"', '"say ""hi"""'], ['=a,b', '"\'=a,b"']])('%s', (v, expected) => {
    expect(csvCell(v)).toBe(expected);
  });
  it('writes dates and money in a form a spreadsheet reads', () => {
    const table = { cols: [{ key: 'd', kind: 'date' as const }, { key: 'm', kind: 'money' as const }], rows: [[{ y: 2026, m: 2, d: 3 }, D('-5.5')]] };
    expect(toCsv(table, translator({ 'col.d': 'Date', 'col.m': 'Sum' }, {}))).toBe('\ufeffDate,Sum\r\n2026-02-03,-5.50\r\n');
  });
});

describe('untrusted values', () => {
  it('keeps only what the calculator has', () => {
    expect(valuesFor(percentage, { mode: 'evil', pct: '5', num: 7, x: '1', part: 'a'.repeat(201), _units: 'mars' })).toEqual({ pct: '5' });
    expect(valuesFor(percentage, null)).toEqual({});
  });
  it('limits the number of rows', () => {
    const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`courses.${i}.credits`, '3']));
    expect(Object.keys(valuesFor(gpa, { 'courses.n': '9999', ...many }))).toHaveLength(31);
  });
  it('settings: known names and values only', () => {
    expect(cleanSettings({ theme: 'swiss', mode: 'evil', extra: 1, text: ['large'] })).toEqual({ theme: 'swiss' });
  });
});

describe('history', () => {
  const entry = (id: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({ id, calc: 'tip', lang: 'en', at: 1, values: {}, shown: '1', ...more });
  it('drops malformed and repeated entries and over-long text', () => {
    const list = cleanHistory([entry('a'), entry('a'), null, 5, { id: 'b' }, entry('c', { name: 'x'.repeat(81), note: 'ok' }), entry('<b>')]);
    expect(list.map((e) => e.id)).toEqual(['a', 'c']);
    expect(list[1]).toMatchObject({ note: 'ok' });
    expect(list[1]).not.toHaveProperty('name');
  });
  it('keeps 50 loose entries and every one in a folder', () => {
    const list = [...Array.from({ length: 60 }, (_, i) => entry(`n${i}`)), ...Array.from({ length: 9 }, (_, i) => entry(`f${i}`, { folder: 'Work' }))];
    expect(trimHistory(list)).toHaveLength(59);
  });
  it('a folder used by an imported entry is created', () => {
    const b = parseBackup(JSON.stringify({ format: 'web-products', version: 1, history: [entry('a', { folder: 'Trip' })] }));
    expect(b?.folders).toEqual(['Trip']);
  });
});

describe('consent', () => {
  const yes = { ads: true, stats: true };
  const no = { ads: false, stats: false };
  it.each([
    ['consent region, no choice', true, null, false, { stats: false, ads: 'none', ask: true }],
    ['consent region, refused', true, no, false, { stats: false, ads: 'none', ask: false }],
    ['consent region, accepted', true, yes, false, { stats: true, ads: 'all', ask: false }],
    ['consent region with GPC', true, null, true, { stats: false, ads: 'none', ask: false }],
    ['elsewhere', false, null, false, { stats: true, ads: 'all', ask: false }],
    ['elsewhere, refused', false, no, false, { stats: false, ads: 'basic', ask: false }],
    ['elsewhere with GPC', false, null, true, { stats: true, ads: 'basic', ask: false }],
  ] as const)('%s', (_, needs, choice, signal, expected) => expect(decide(needs, choice, signal)).toEqual(expected));
});
