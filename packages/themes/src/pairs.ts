import { contrast, mix, readable } from './color.ts';
import type { Mode, Palette, Theme } from './types.ts';

type Pair = [fg: keyof Palette, bg: keyof Palette, min: number];
/** Text and background combinations that the shared markup really uses. */
export const PAIRS: Pair[] = [
  ...(['bg', 'surface', 'subtle'] as const).flatMap((b): Pair[] => [['text', b, 4.5], ['muted', b, 4.5], ['link', b, 4.5], ['focus', b, 3]]),
  ['danger', 'surface', 4.5],
  ['danger', 'bg', 4.5],
  ['fieldText', 'fieldBg', 4.5],
  ['muted', 'fieldBg', 4.5],
  ['focus', 'fieldBg', 3],
  ['onAccent', 'accent', 4.5],
  ['resultText', 'resultBg', 4.5],
  ['resultMuted', 'resultBg', 4.5],
  ['btnText', 'btnBg', 4.5],
  ['tabText', 'tabBg', 4.5],
];

export function failures(theme: Theme, mode: Mode, accent: string, high: boolean): string[] {
  const p = high ? highContrast(theme.palette(mode, accent), mode) : theme.palette(mode, accent);
  const back = high ? undefined : theme.backdrop?.(mode, accent);
  const out: string[] = [];
  for (const [fg, bg, base] of PAIRS) {
    const min = high && base > 3 ? 7 : base;
    // See-through cards: the text must pass on the card over every colour of the backdrop
    const grounds = back && bg !== 'bg' ? back.colours.map((c) => mix(c, p[bg], back.surfaceAlpha)) : back && bg === 'bg' ? back.colours : [p[bg]];
    for (const g of grounds) {
      const ratio = contrast(p[fg], g);
      if (ratio < min) out.push(`${theme.id} ${mode} ${accent}${high ? ' high' : ''}: ${fg} on ${bg} (${g}) ${ratio.toFixed(2)} < ${min}`);
    }
  }
  if (high && contrast(p.border, p.surface) < 3) out.push(`${theme.id} ${mode} ${accent} high: border on surface`);
  return out;
}

/** High contrast: plain backgrounds, black or white text, visible borders. AAA (7:1) for text. */
export function highContrast(p: Palette, mode: Mode): Palette {
  const [paper, ink] = mode === 'light' ? ['#ffffff', '#000000'] : ['#000000', '#ffffff'];
  const grounds = [paper];
  return {
    ...p,
    bg: paper, surface: paper, subtle: paper, fieldBg: paper, resultBg: paper,
    text: ink, fieldText: ink, resultText: ink, border: ink, focus: ink,
    muted: readable(p.muted, grounds, 7),
    resultMuted: ink,
    link: readable(p.link, grounds, 7),
    danger: readable(p.danger, grounds, 7),
    btnBg: ink, btnText: paper, tabBg: ink, tabText: paper, accent: ink, onAccent: paper,
  };
}
