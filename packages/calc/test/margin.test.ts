import { describe, expect, it } from 'vitest';
import def from '../src/calcs/margin.ts';
import { calc, errors, near, val } from './helpers.ts';

// Expected values: worked by hand; markup and margin are linked by margin = markup / (1 + markup).
describe('margin', () => {
  it('finds margin, profit and markup', () => {
    const r = calc(def);
    expect([val(r, 'margin'), val(r, 'profit')].map(String)).toEqual(['40', '40']);
    near(val(r, 'markup'), '66.666667');
  });
  it('finds the price for a wanted margin', () => {
    const r = calc(def, { mode: 'price', cost: '60', margin: '50' });
    expect([val(r, 'price'), val(r, 'profit'), val(r, 'markup')].map(String)).toEqual(['120', '60', '100']);
    expect(val(calc(def, { mode: 'price' }), 'price').toString()).toBe('100');
  });
  it('finds the price from a markup, and the margin that price gives', () => {
    const r = calc(def, { mode: 'markup', cost: '60', markup: '50' });
    expect([val(r, 'price'), val(r, 'profit')].map(String)).toEqual(['90', '30']);
    near(val(r, 'margin'), '33.333333');
    expect(val(calc(def, { cost: '60', price: '90' }), 'markup').toString()).toBe('50');
  });
  it('shows a loss as a negative margin', () => {
    const r = calc(def, { cost: '100', price: '80' });
    expect([val(r, 'margin'), val(r, 'markup')].map(String)).toEqual(['-25', '-20']);
    expect(r.notes).toEqual(['loss']);
  });
  it('leaves out markup when the cost is 0', () => {
    const r = calc(def, { cost: '0', price: '50' });
    expect(val(r, 'margin').toString()).toBe('100');
    expect(r.more!.map((o) => o.key)).toEqual(['profit']);
    expect(r.notes).toEqual(['noMarkup']);
  });
  it('leaves out margin when the price becomes 0', () => {
    const r = calc(def, { mode: 'markup', markup: '-100' });
    expect(r.more!.map((o) => o.key)).toEqual(['profit']);
    expect(r.notes).toEqual(['loss', 'noMargin']);
  });
  it('rejects impossible input', () => {
    expect(errors(def, { price: '0' })).toEqual({ price: 'divzero' });
    expect(errors(def, { mode: 'price', margin: '100' })).toEqual({ margin: 'marginMax' });
    expect(errors(def, { mode: 'markup', markup: '-101' })).toEqual({ markup: 'min' });
    expect(errors(def, { cost: '-1' })).toEqual({ cost: 'negative' });
    expect(errors(def, { cost: 'x' })).toEqual({ cost: 'number' });
  });
});
