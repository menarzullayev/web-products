import { describe, expect, it } from 'vitest';
import { contrast } from '../src/color.ts';
import { THEME_IDS } from '../src/index.ts';
import { failures } from '../src/pairs.ts';
import { THEMES } from '../src/registry.ts';

it('contrast matches the WCAG reference values', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  // WebAIM contrast checker: #777777 on white is 4.48
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});
it('every theme is registered', () => expect(THEMES.map((t) => t.id)).toEqual([...THEME_IDS]));
describe.each(THEMES.map((t) => [t.id, t] as const))('%s', (_, theme) => {
  it('is readable in every mode, accent and contrast setting', () => {
    const found = (['light', 'dark'] as const).flatMap((m) => theme.accents.flatMap((a) => [false, true].flatMap((h) => failures(theme, m, a, h))));
    expect(found).toEqual([]);
  });
});
