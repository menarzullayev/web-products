import { readable } from '../color.ts';
import type { Theme } from '../types.ts';

const INK = '#111318';

export default {
  id: 'dark',
  fonts: ['@fontsource-variable/plus-jakarta-sans/wght.css', '@fontsource-variable/manrope/wght.css', '@fontsource-variable/jetbrains-mono/wght.css'],
  accents: ['#f59e0b', '#2dd4bf', '#38bdf8', '#a78bfa', '#fb7185', '#a3e635'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#eef1f6' : '#111318';
    const surface = light ? '#ffffff' : '#1c2029';
    const subtle = light ? '#f2f4f9' : '#232834';
    const text = light ? '#141a26' : '#f4f6fa';
    const link = readable(accent, [bg, surface, subtle, light ? '#e3e7ef' : '#2c3240'], 4.6);
    return {
      bg, surface, subtle, text,
      muted: light ? '#525c73' : '#9aa3b5',
      border: light ? '#d9dee9' : '#2e3341',
      fieldBg: light ? '#f4f6fa' : '#14171e', fieldText: text,
      accent, onAccent: INK, link,
      resultBg: light ? '#f6f8fc' : '#232834', resultText: text,
      resultMuted: light ? '#525c73' : '#9aa3b5',
      btnBg: accent, btnText: INK,
      tabBg: light ? '#ffffff' : '#2c3240', tabText: link,
      danger: light ? '#b3261e' : '#ffb4ab',
      focus: light ? readable(accent, [bg, '#ffffff'], 4.6) : accent,
    };
  },
  vars: (mode, p) => {
    const light = mode === 'light';
    const high = p.bg === p.surface;
    return {
      well: high ? p.bg : light ? '#e3e7ef' : '#171a21',
      raised: high ? p.bg : light ? '#ffffff' : '#2c3240',
      // The number is large bold text, so 3:1 is enough and the accent stays bright
      value: readable(p.accent, [p.resultBg], 3.2),
      shadow: light ? '0 14px 30px -16px rgb(20 26 38 / 0.25)' : '0 14px 34px -10px rgb(0 0 0 / 0.55)',
      glow: `0 4px 14px ${p.accent}47`,
    };
  },
} satisfies Theme;
