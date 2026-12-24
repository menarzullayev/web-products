import { describe, expect, it } from 'vitest';
import def from '../src/calcs/calorie.ts';
import { calc, errors, val } from './helpers.ts';

// Expected values: worked by hand from the equation in Mifflin, St Jeor et al., Am J Clin Nutr 1990;51:241-7:
// 10 x kg + 6.25 x cm - 5 x years + 5 (men) or - 161 (women)
describe('calorie', () => {
  const out = (r: ReturnType<typeof calc>, ...keys: string[]) => keys.map((k) => val(r, k).toString());
  it('works out a man: 700 + 1093.75 - 150 + 5 = 1648.75', () => {
    const r = calc(def, { sex: 'male', activity: 'moderate' });
    expect(out(r, 'bmr', 'maintenance')).toEqual(['1649', '2556']);
    expect(out(r, 'bmrKj', 'maintenanceKj')).toEqual(['6898', '10692']);
  });
  it('works out a woman: 600 + 1031.25 - 125 - 161 = 1345.25', () =>
    expect(out(calc(def, { age: '25', height: '165', weight: '60', activity: 'sedentary' }), 'bmr', 'maintenance')).toEqual(['1345', '1614']));
  it.each([
    ['sedentary', '1779'],
    ['light', '2039'],
    ['moderate', '2298'],
    ['active', '2558'],
    ['very', '2817'],
  ])('applies the %s factor to 1482.75', (activity, kcal) => expect(val(calc(def, { activity }), 'maintenance').toString()).toBe(kcal));
  // 154.323584 lb = 70 kg, 5 ft 8.897638 in = 175 cm
  it('takes imperial input', () =>
    expect(val(calc(def, { height: '5', height_in: '8.897638', weight: '154.323584' }, { units: 'imperial' }), 'bmr').toString()).toBe('1483'));
  it('is for adults only and rejects impossible input', () => {
    expect(errors(def, { age: '17' })).toEqual({ age: 'min' });
    expect(errors(def, { age: '101', height: '0', weight: '0' })).toEqual({ age: 'max', height: 'positive', weight: 'positive' });
    expect(errors(def, { age: '100', height: '1', weight: '1' })).toEqual({ _: 'outOfRange' });
  });
});
