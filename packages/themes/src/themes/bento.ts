import { mix, onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'bento',
  fonts: ['@fontsource-variable/plus-jakarta-sans/wght.css', '@fontsource-variable/manrope/wght.css', '@fontsource-variable/jetbrains-mono/wght.css'],
  accents: ['#ffd644', '#ff9f66', '#8fd694', '#8cc8ff', '#c9b0ff', '#ffa3bd'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#f8f5ec' : '#161512';
    const surface = light ? '#ffffff' : '#22201b';
    const subtle = light ? '#f1ece0' : '#2b2822';
    const text = light ? '#181714' : '#f5f3ee';
    const ink = '#181714';
    const link = readable(accent, [bg, surface, subtle], 4.6);
    return {
      bg, surface, subtle, text,
      muted: light ? '#635e52' : '#b3ada0',
      border: light ? '#e6dfce' : '#3d382f',
      fieldBg: surface, fieldText: text,
      accent, onAccent: ink, link,
      resultBg: accent, resultText: ink, resultMuted: readable(mix(accent, ink, 0.72), [accent], 4.6),
      btnBg: light ? ink : accent, btnText: light ? '#ffffff' : ink,
      tabBg: light ? ink : accent, tabText: onColor(light ? ink : accent, ink),
      danger: light ? '#b3261e' : '#ffb4ab',
      focus: light ? ink : accent,
    };
  },
} satisfies Theme;
