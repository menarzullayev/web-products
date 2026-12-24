import { mix, onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'hardware',
  fonts: ['@fontsource-variable/dm-sans/wght.css', '@fontsource-variable/jetbrains-mono/wght.css', '@fontsource-variable/inter/wght.css'],
  accents: ['#f2b705', '#f47a2a', '#ec6a5c', '#86b36b', '#6fa3d8', '#b9a5e0'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#e6e1d6' : '#181816';
    const surface = light ? '#f4f0e6' : '#262521';
    const subtle = light ? '#e5e0d4' : '#1c1b18';
    const text = light ? '#1f1e1b' : '#f0ece1';
    const onAccent = onColor(accent, '#1c1a14');
    return {
      bg, surface, subtle, text,
      muted: light ? '#48443d' : '#c8c2b4',
      border: light ? '#c9c1b1' : '#45423b',
      fieldBg: light ? '#e5e0d4' : '#1a1917', fieldText: text,
      accent, onAccent, link: readable(light ? mix(accent, '#000000', 0.3) : accent, [bg, surface, subtle]),
      resultBg: light ? '#232821' : '#151a13', resultText: '#eaefe3', resultMuted: '#9fab97',
      btnBg: accent, btnText: onAccent,
      tabBg: light ? '#fbf8f0' : '#3d3b35', tabText: text,
      danger: light ? '#a8211a' : '#ffb4ab',
      focus: light ? text : accent,
    };
  },
  vars(mode, p) {
    const light = mode === 'light';
    // High contrast passes black or white as the accent: keys and bezel follow the plain colours
    const plain = p.accent === '#000000' || p.accent === '#ffffff';
    return {
      key: plain ? p.surface : light ? '#f9f6ee' : '#35332e',
      edge: plain ? p.border : light ? '#bfb6a3' : '#0c0c0b',
      shine: plain ? 'transparent' : light ? '#ffffff' : '#ffffff1f',
      dark: plain ? p.text : light ? '#2c2b28' : '#57544d',
      onDark: plain ? p.bg : '#f4f0e6',
      accentEdge: plain ? p.border : mix(p.accent, '#000000', 0.28),
      bezel: plain ? p.text : light ? '#1a1d19' : '#0a0b09',
    };
  },
} satisfies Theme;
