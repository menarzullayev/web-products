import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { distance, plain, search, type IndexItem } from '../src/search.ts';
import { pressText } from '../src/calculator/MathInput.tsx';

const content = new URL('../../../apps/sunnycalculator/src/content/', import.meta.url);
const ids = readdirSync(content, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const read = (id: string, lang: string) => JSON.parse(readFileSync(new URL(`${id}/${lang}.json`, content), 'utf8')) as { name: string; tag: string; search: string[] };
/** The same index that the site builds. */
const index = (lang: string): IndexItem[] => ids.map((id) => {
  const [c, en] = [read(id, lang), read(id, 'en')];
  return { id, name: c.name, tag: c.tag, url: id, words: (lang === 'en' ? c.search : [...c.search, en.name, ...en.search]).join(' ') };
});
const first = (lang: string, q: string) => search(index(lang), q, lang)[0]?.id;

describe('search', () => {
  it.each([
    ['en', 'morgage', 'mortgage'], ['en', 'mortage', 'mortgage'], ['en', 'percentge', 'percentage'], ['en', 'vat', 'sales-tax'], ['en', 'how much is a mortgage', 'mortgage'], ['en', 'house payment', 'mortgage'],
    ['en', 'standard deviaton', 'standard-deviation'], ['en', 'cm to inches', 'unit-converter'], ['en', 'plot', 'graphing'], ['en', 'BMI', 'bmi'], ['en', 'tdee', 'calorie'],
    ['es', 'hipoteca', 'mortgage'], ['es', 'porcentage', 'percentage'], ['es', 'prestamo', 'loan'], ['pt', 'emprestimo', 'loan'], ['pt', 'porcentagem', 'percentage'], ['pt', 'gorjeta', 'tip'],
    ['ru', 'ипотка', 'mortgage'], ['ru', 'проценты', 'percentage'], ['ru', 'имт', 'bmi'], ['ru', 'обьем', 'volume'], ['ru', 'mortgage', 'mortgage'],
    ['uz', "o'rtacha", 'average'], ['uz', 'o’rtacha', 'average'], ['uz', 'oʻrtacha', 'average'], ['uz', 'ortacha', 'average'], ['uz', 'фоиз', 'percentage'], ['uz', 'ўртача', 'average'], ['uz', 'кредит', 'loan'], ['uz', 'ҳажм', 'volume'], ['uz', 'ёш', 'age'], ['uz', 'ipateka', 'mortgage'], ['uz', 'skidka', 'discount'],
  ])('%s "%s" → %s', (lang, q, id) => expect(first(lang, q)).toBe(id));
  it('nothing typed shows everything; nonsense shows nothing', () => {
    expect(search(index('en'), ' ')).toHaveLength(ids.length);
    expect(search(index('en'), 'qqqzzzxxx')).toEqual([]);
  });
  it('reads Uzbek Cyrillic as Latin', () => expect(['Ўзбек', 'ғишт', 'Елена', 'мева', 'шаҳар', 'маъно'].map((s) => plain(s, 'uz'))).toEqual(['ozbek', 'gisht', 'yelena', 'meva', 'shahar', 'mano']));
  it('counts edits', () => {
    expect([distance('morgage', 'mortgage', 2), distance('tpi', 'tip', 1), distance('loan', 'loan', 1)]).toEqual([1, 1, 0]);
    expect(distance('abc', 'xyz', 1)).toBeGreaterThan(1);
  });
});

describe('keypad on plain text', () => {
  it.each([
    ['12', 2, 'back', '1', 1], ['sin(', 4, 'back', '', 0], ['5+ans', 5, 'back', '5+', 2], ['2√(', 3, 'back', '2', 1], ['1+2', 1, '×', '1×+2', 2], ['(1', 2, '()', '(1)', 3], ['2×', 2, '()', '2×(', 3], ['99', 2, 'clear', '', 0],
  ])('%s at %i, %s', (value, at, action, want, caret) => expect(pressText(value, at, at, action)).toEqual({ value: want, caret }));
  it('replaces a selection', () => expect(pressText('1234', 1, 3, '9')).toEqual({ value: '194', caret: 2 }));
});
