import { onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

const INK = '#111111';
const BLOCKS = ['#5ce1e6', '#ff6b5b', '#ffe500'];
/** The two loud colours that go with the chosen accent. */
const companions = (accent: string) => BLOCKS.filter((c) => c !== accent) as [string, string];

export default {
  id: 'neubrutalism',
  fonts: ['@fontsource/archivo-black/400.css', '@fontsource-variable/space-grotesk/wght.css', '@fontsource-variable/jetbrains-mono/wght.css', '@fontsource-variable/inter/wght.css'],
  accents: ['#ffe500', '#ff6b5b', '#5ce1e6', '#a3e635', '#c4a1ff', '#ff90c8'],
  palette(mode, accent) {
    const light = mode === 'light';
    const bg = light ? '#fffdf5' : '#18181b';
    const surface = light ? '#ffffff' : '#27272a';
    const subtle = light ? '#f4efe0' : '#202024';
    const text = light ? INK : '#fafafa';
    const block = companions(accent)[0];
    return {
      bg, surface, subtle, text,
      muted: light ? '#4a473f' : '#c6c6cc',
      border: light ? INK : '#000000',
      fieldBg: surface, fieldText: text,
      accent, onAccent: onColor(accent, INK), link: light ? text : readable(accent, [bg, surface, subtle]),
      resultBg: block, resultText: INK, resultMuted: INK,
      btnBg: accent, btnText: onColor(accent, INK),
      tabBg: INK, tabText: readable(accent, [INK]),
      danger: light ? '#b3261e' : '#ffb4ab',
      focus: light ? INK : accent,
    };
  },
  vars(_, p) {
    // High contrast passes black or white as the accent: the colour blocks turn plain there
    const plain = p.accent === '#000000' || p.accent === '#ffffff';
    const [b, c] = plain ? [p.surface, p.surface] : companions(p.accent);
    return { c1: plain ? p.surface : p.accent, c2: b, c3: c, onC: plain ? p.text : INK };
  },
} satisfies Theme;
