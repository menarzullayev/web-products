import { onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'swiss',
  fonts: ['@fontsource-variable/inter/wght.css'],
  accents: ['#ff4d00', '#e4002b', '#0057ff', '#00875a', '#ffc400', '#c2007a'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#ffffff' : '#0d0d0d';
    const subtle = light ? '#f4f4f4' : '#161616';
    const text = light ? '#000000' : '#ffffff';
    const muted = light ? '#525252' : '#a3a3a3';
    const onAccent = onColor(accent, '#000000');
    return {
      bg, surface: bg, subtle, text, muted,
      border: text,
      fieldBg: bg, fieldText: text,
      accent, onAccent,
      link: readable(accent, [bg, subtle], 4.6),
      resultBg: bg, resultText: text, resultMuted: muted,
      btnBg: accent, btnText: onAccent,
      tabBg: text, tabText: bg,
      danger: light ? '#b3001b' : '#ff8a80',
      focus: readable(accent, [bg, subtle], 3.2),
    };
  },
} satisfies Theme;
