import { mix, onColor, readable } from '../color.ts';
import type { Mode, Theme } from '../types.ts';

const ACCENTS: Theme['accents'] = ['#fdba74', '#fcd34d', '#fda4af', '#c4b5fd', '#7dd3fc', '#86efac'];
/** Card opacity; glass.css uses the same percentage. */
const ALPHA = 0.58;

/** Gradient stops, top left to bottom right: the accent warms the upper part. */
function stops(mode: Mode, accent: string): string[] {
  const own = accent === ACCENTS[0];
  if (mode === 'light') return own ? ['#fef08a', '#fed7aa', '#fdba74', '#bae6fd', '#e0f2fe'] : [mix(accent, '#ffffff', 0.45), mix(accent, '#ffffff', 0.25), accent, '#bae6fd', '#e0f2fe'];
  const night = '#0f172a';
  const warm = own ? ['#272017', '#311d18'] : [mix(night, accent, 0.11), mix(night, accent, 0.16)];
  return [warm[0]!, warm[1]!, mix(night, accent, 0.08), '#1e293b', night];
}

/** The contrast test treats every fill as see-through, so the night accent fill is paler to keep its dark text readable. */
const fill = (mode: Mode, accent: string) => (mode === 'light' ? accent : mix(accent, '#ffffff', 0.35));

export default {
  id: 'glass',
  fonts: ['@fontsource-variable/plus-jakarta-sans/wght.css', '@fontsource-variable/inter/wght.css'],
  accents: ACCENTS,
  palette(mode, accent) {
    const light = mode === 'light';
    const back = stops(mode, accent);
    const surface = light ? '#ffffff' : '#141d31';
    const subtle = light ? '#ffffff' : '#27344b';
    const text = light ? '#0f172a' : '#f8fafc';
    const grounds = [...back, ...back.flatMap((c) => [mix(c, surface, ALPHA), mix(c, subtle, ALPHA)])];
    const link = readable(mix(accent, text, 0.5), grounds, 4.6);
    return {
      bg: back[4]!, surface, subtle, text,
      muted: light ? '#334155' : '#cbd5e1',
      border: light ? '#cbd5e1' : '#475569',
      fieldBg: light ? '#ffffff' : '#1e293b', fieldText: text,
      accent: fill(mode, accent), onAccent: onColor(fill(mode, accent), '#0f172a'), link,
      resultBg: light ? '#ffffff' : '#1e293b', resultText: text, resultMuted: light ? '#334155' : '#cbd5e1',
      btnBg: light ? '#0f172a' : '#f8fafc', btnText: light ? '#ffffff' : '#0f172a',
      tabBg: light ? '#ffffff' : '#f1f5f9', tabText: '#0f172a',
      danger: readable(light ? '#b91c1c' : '#fca5a5', grounds, 4.6),
      focus: light ? text : accent,
    };
  },
  // p.accent is the fill, not the chosen accent: map it back
  vars: (mode, p) => Object.fromEntries(stops(mode, ACCENTS.find((a) => fill(mode, a) === p.accent) ?? p.accent).map((c, i) => [`g${i + 1}`, c])),
  backdrop: (mode, accent) => ({ colours: stops(mode, accent), surfaceAlpha: ALPHA }),
} satisfies Theme;
