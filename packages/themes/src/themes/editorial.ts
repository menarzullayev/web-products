import { mix, onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'editorial',
  fonts: [
    '@fontsource-variable/newsreader/wght.css', '@fontsource-variable/newsreader/wght-italic.css',
    '@fontsource-variable/lora/wght.css', '@fontsource-variable/lora/wght-italic.css',
    '@fontsource/ibm-plex-sans/400.css', '@fontsource/ibm-plex-sans/500.css', '@fontsource/ibm-plex-sans/600.css',
  ],
  accents: ['#8f520b', '#8c2f39', '#1f4e79', '#2f5d3a', '#5e3a6e', '#1d5c63'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#f7f3ea' : '#161411';
    const subtle = light ? '#efe9dc' : '#1f1c18';
    const text = light ? '#1b1916' : '#efeae0';
    const muted = light ? '#5c564c' : '#aca496';
    // Dark paper needs a lighter ink of the same hue
    const ink = light ? accent : mix(accent, '#ffdfae', 0.45);
    const link = readable(ink, [bg, subtle], 4.6);
    return {
      bg, surface: bg, subtle, text, muted,
      border: light ? '#d5ccb9' : '#3a342b',
      fieldBg: bg, fieldText: text,
      accent: link, onAccent: onColor(link, '#161411'),
      link,
      resultBg: subtle, resultText: text, resultMuted: muted,
      btnBg: text, btnText: bg,
      tabBg: bg, tabText: text,
      danger: light ? '#a3221b' : '#ffb4ab',
      focus: link,
    };
  },
} satisfies Theme;
