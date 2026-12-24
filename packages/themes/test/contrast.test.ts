import { describe, expect, it } from 'vitest';
import { contrast, mix } from '../src/color.ts';
import { THEME_IDS } from '../src/index.ts';
import { failures } from '../src/pairs.ts';
import { THEMES } from '../src/registry.ts';
import { skyVars } from '../src/sky.ts';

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
  it('stays readable on the light behind the page, at every hour', () => {
    for (const mode of ['light', 'dark'] as const)
      for (const accent of theme.accents) {
        const p = theme.palette(mode, accent);
        const sky = Object.entries(skyVars(theme, mode, accent, p));
        expect(sky).toHaveLength(4);
        for (const [part, colour] of sky)
          for (const ground of theme.backdrop?.(mode, accent).colours ?? [p.bg]) {
            const lit = mix(ground, colour.slice(0, 7), parseInt(colour.slice(7), 16) / 255);
            for (const ink of [p.text, p.muted, p.link]) expect(contrast(ink, lit), `${mode} ${accent} ${part}`).toBeGreaterThanOrEqual(4.5);
          }
      }
  });
});
