import { mix, onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'soft',
  fonts: ['@fontsource-variable/plus-jakarta-sans/wght.css', '@fontsource-variable/manrope/wght.css'],
  accents: ['#f4bb45', '#ec8a66', '#74c293', '#72ade6', '#ab97e8', '#e98cab'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#e8e5e0' : '#2a2927';
    const subtle = light ? '#e1ded8' : '#242321';
    const text = light ? '#1f1e1c' : '#f2efe9';
    const link = readable(accent, [bg, subtle], 4.6);
    return {
      // Neumorphism: cards share the page colour, only light and shadow lift them
      bg, surface: bg, subtle, text,
      muted: light ? '#4f4b44' : '#bfb9af',
      border: light ? '#d8d4cd' : '#3b3936',
      fieldBg: subtle, fieldText: text,
      accent, onAccent: onColor(accent, '#1f1e1c'), link,
      resultBg: subtle, resultText: text, resultMuted: light ? '#4f4b44' : '#bfb9af',
      btnBg: accent, btnText: onColor(accent, '#1f1e1c'),
      tabBg: light ? mix(subtle, accent, 0.2) : mix(subtle, accent, 0.16), tabText: text,
      danger: light ? '#a1201a' : '#ffb4ab',
      focus: light ? '#1f1e1c' : '#f2efe9',
    };
  },
  vars(mode, p) {
    // Pure white or black page means high contrast: no shadows, solid edges
    if (p.bg === '#ffffff' || p.bg === '#000000') return { edge: p.border, lift: '0 0 #0000', liftS: '0 0 #0000', sink: '0 0 #0000' };
    const [hi, lo] = mode === 'light' ? ['#ffffff', '#c2beb5'] : ['#383633', '#1a1917'];
    return {
      // Outline of controls, 3:1 so that they do not depend on the shadows
      edge: readable(mix(p.bg, p.text, 0.3), [p.bg], 3),
      lift: `7px 7px 16px ${lo}, -7px -7px 16px ${hi}`,
      liftS: `3px 3px 8px ${lo}, -3px -3px 8px ${hi}`,
      sink: `inset 3px 3px 7px ${lo}, inset -3px -3px 7px ${hi}`,
    };
  },
} satisfies Theme;
