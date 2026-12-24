import { describe, expect, it } from 'vitest';
import { D, formatMoney, formatNumber, formatVal, parseList, parseNumber, type NumberFormat, type Prefs } from '../src/index.ts';

const p = (o: Partial<Prefs> = {}): Prefs => ({ lang: 'en', format: 'point', decimals: 'auto', currency: '$', units: 'metric', ...o });

describe('parseNumber', () => {
  it.each<[string, NumberFormat, string | null]>([
    ['$1,250.00', 'point', '1250'],
    ['75 kg', 'point', '75'],
    ['1,234', 'point', '1234'],
    ['1,234', 'comma', '1.234'],
    ['1,234', 'space', '1.234'],
    ['1.234', 'comma', '1234'],
    ['1.234', 'point', '1.234'],
    ['1.234', 'space', '1.234'],
    ['0,125', 'point', '0.125'],
    ['12,5', 'point', '12.5'],
    ['1.234,5', 'point', '1234.5'],
    ['1,234.5', 'comma', '1234.5'],
    ['1 234,5', 'point', '1234.5'],
    ['1\u00a0234\u00a0567,89', 'space', '1234567.89'],
    ['1,234,567', 'comma', '1234567'],
    ['12,34,567', 'point', '1234567'],
    ["50 000 so'm", 'space', '50000'],
    ['R$ 1.500,50', 'comma', '1500.5'],
    ['-$20', 'point', '-20'],
    ['\u22125', 'point', '-5'],
    ['+7', 'point', '7'],
    ['15%', 'point', '15'],
    ['60 km/h', 'point', '60'],
    ['1.5e3', 'point', '1500'],
    ['.5', 'point', '0.5'],
    ['5.', 'point', '5'],
    ['', 'point', null],
    ['-', 'point', null],
    ['abc', 'point', null],
    ['1 2 3', 'point', null],
    ['1.2.3', 'point', null],
    ['12abc34', 'point', null],
    ['1,23,4', 'point', null],
    ['5 ft 10', 'point', null],
    ['--5', 'point', null],
  ])('%j in %s format is %s', (text, format, expected) => {
    expect(parseNumber(text, format)?.toFixed() ?? null).toBe(expected);
  });
});

describe('parseList', () => {
  it.each<[string, NumberFormat, string[] | null]>([
    ['4, 8, 15', 'point', ['4', '8', '15']],
    ['4,8,15', 'point', ['4', '8', '15']],
    ['4,8,15', 'comma', ['4', '8', '15']],
    ['1,5; 2,5', 'space', ['1.5', '2.5']],
    ['1.5\n2.5', 'point', ['1.5', '2.5']],
    ['1, x', 'point', null],
  ])('%j in %s', (text, format, expected) => {
    expect(parseList(text, format)?.map(String) ?? null).toEqual(expected);
  });
});

describe('formatNumber', () => {
  it.each<[string, Partial<Prefs>, string]>([
    ['1234.5', {}, '1,234.5'],
    ['1234.5', { format: 'space' }, '1\u00a0234,5'],
    ['1234.5', { format: 'comma' }, '1.234,5'],
    ['1234.5', { decimals: '2' }, '1,234.50'],
    ['0.5', { decimals: '0' }, '1'],
    ['33.333333333333', {}, '33.33333333'],
    ['0.1', {}, '0.1'],
    ['-0.0000000', {}, '0'],
    ['-12', {}, '\u221212'],
    ['1500000000000000', {}, '1.5 × 10¹⁵'],
    ['0.00000012', { format: 'comma' }, '1,2 × 10⁻⁷'],
    ['999999999999999', {}, '999,999,999,999,999'],
  ])('%s', (v, prefs, expected) => {
    expect(formatNumber(D(v), p(prefs))).toBe(expected);
  });
  it('puts each currency where it belongs', () => {
    const v = D('-1234.5');
    expect(formatMoney(v, p())).toBe('\u2212$1,234.50');
    expect(formatMoney(v, p({ currency: '€', format: 'comma' }))).toBe('\u22121.234,50\u00a0€');
    expect(formatMoney(v, p({ currency: 'R$', format: 'comma' }))).toBe('\u2212R$\u00a01.234,50');
    expect(formatMoney(v, p({ currency: 'soʻm', format: 'space' }))).toBe("\u22121\u00a0234,50\u00a0soʻm");
  });
  it('uses the right plural words', () => {
    const span = (lang: string, year: number) => formatVal({ kind: 'span', v: { year } }, p({ lang, format: 'space' }), String).replace(/\u00a0/g, ' ');
    expect([1, 2, 5].map((n) => span('ru', n))).toEqual(['1 год', '2 года', '5 лет']);
    expect(span('uz', 5)).toBe('5 yil');
    expect(span('es', 1)).toBe('1 año');
    expect(span('pt', 2)).toBe('2 anos');
  });
});
