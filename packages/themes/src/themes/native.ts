import { mix, onColor, readable } from '../color.ts';
import type { Theme } from '../types.ts';

export default {
  id: 'native',
  fonts: [],
  accents: ['#ffe07d', '#bcdcff', '#bfe8ac', '#dccdff', '#ffcfdc', '#a6ebdd'],
  palette(mode, accent) {
    const light = mode === 'light';
    // Tonal surfaces: a neutral base with more and more of the accent in it
    const tone = (share: number) => mix(light ? '#ffffff' : '#121210', accent, share);
    const bg = tone(light ? 0.05 : 0.025);
    const surface = tone(light ? 0.2 : 0.075);
    const subtle = tone(light ? 0.34 : 0.13);
    const fieldBg = tone(light ? 0.4 : 0.14);
    const text = light ? '#1d1b14' : '#eae6dc';
    const primary = light ? readable(accent, [bg, surface, subtle], 5.4) : mix(accent, '#000000', 0.08);
    const resultBg = light ? accent : mix('#121210', accent, 0.3);
    const resultText = light ? mix(accent, '#000000', 0.86) : mix(accent, '#ffffff', 0.35);
    const tabBg = light ? mix(accent, '#ffffff', 0.1) : mix('#121210', accent, 0.34);
    return {
      bg, surface, subtle, text,
      muted: light ? '#4b4739' : '#c8c4b8',
      border: mix(light ? '#c9c7c0' : '#45443f', accent, 0.14),
      fieldBg, fieldText: text,
      accent, onAccent: onColor(accent, '#1d1b14'),
      link: readable(primary, [bg, surface, subtle], 4.6),
      resultBg, resultText, resultMuted: readable(mix(resultText, resultBg, 0.22), [resultBg], 4.6),
      btnBg: primary, btnText: light ? '#ffffff' : mix(accent, '#000000', 0.82),
      tabBg, tabText: onColor(tabBg, '#1d1b14', light ? '#ffffff' : mix(accent, '#ffffff', 0.55)),
      danger: light ? '#a1201a' : '#ffb4ab',
      focus: light ? primary : accent,
    };
  },
} satisfies Theme;
