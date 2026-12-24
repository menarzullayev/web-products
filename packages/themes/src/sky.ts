import { contrast, mix } from './color.ts';
import type { Mode, Palette, Theme } from './types.ts';

/** The light behind the top of the page, by the visitor's clock. */
const LIGHT: Record<Mode, Record<string, string>> = {
  light: { morning: '#ffb59a', day: '#ffd23d', evening: '#ffac70', night: '#b4c0ff' },
  dark: { morning: '#e0705a', day: '#d9a21b', evening: '#d8571c', night: '#4a5fd0' },
};
/** `--sky-<part of day>` as #rrggbbaa: as strong as the text that stands on it allows (4.5:1, with a little room for rounding), and never above two thirds. */
export function skyVars(theme: Theme, mode: Mode, accent: string, p: Palette): Record<string, string> {
  const grounds = theme.backdrop?.(mode, accent).colours ?? [p.bg];
  const alpha = theme.backdrop?.(mode, accent).surfaceAlpha;
  return Object.fromEntries(Object.entries(LIGHT[mode]).map(([part, colour]) => {
    const fits = (share: number) => grounds.every((g) => {
      const lit = mix(g, colour, share);
      const under = alpha === undefined ? [lit] : [lit, mix(lit, p.surface, alpha), mix(lit, p.subtle, alpha)];
      return under.every((u) => [p.text, p.muted, p.link].every((c) => contrast(c, u) >= 4.6));
    });
    let share = 0;
    while (share < 0.66 && fits(share + 0.02)) share += 0.02;
    return [`sky-${part}`, colour + Math.floor(share * 255).toString(16).padStart(2, '0')];
  }));
}
