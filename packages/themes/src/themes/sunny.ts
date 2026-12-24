import { mix, readable } from '../color.ts';
import type { Theme } from '../types.ts';

const INK = '#181714';

export default {
  id: 'sunny',
  fonts: ['@fontsource-variable/plus-jakarta-sans/wght.css', '@fontsource-variable/manrope/wght.css', '@fontsource-variable/jetbrains-mono/wght.css'],
  accents: ['#ffd426', '#ffa45c', '#7fd6a2', '#7cc8ff', '#c3adff', '#ff9dbb'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#ffffff' : '#141310';
    const surface = light ? '#faf9f5' : '#201e19';
    const subtle = light ? '#f4f2eb' : '#2a2720';
    const text = light ? INK : '#f5f3ec';
    const resultBg = light ? mix('#ffffff', accent, 0.18) : mix(bg, accent, 0.09);
    return {
      bg, surface, subtle, text,
      muted: light ? '#68645b' : '#aba69b',
      border: light ? '#ece9df' : '#322f27',
      fieldBg: surface, fieldText: text,
      accent, onAccent: INK,
      link: readable(accent, [bg, surface, subtle], 4.6),
      resultBg, resultText: text,
      resultMuted: light ? '#57534a' : '#d9d5c9',
      btnBg: accent, btnText: INK,
      tabBg: accent, tabText: INK,
      danger: light ? '#b3261e' : '#ffb4ab',
      focus: light ? INK : accent,
    };
  },
  // The big number is ink on the pale panel in light mode and the accent itself in dark mode
  vars: (mode, p) => ({
    value: mode === 'light' ? p.resultText : readable(p.accent, [p.resultBg]),
    resultLine: mix(p.resultBg, p.accent, mode === 'light' ? 0.45 : 0.28),
  }),
} satisfies Theme;
