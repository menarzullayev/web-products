import type { ThemeId } from './index.ts';

export type Mode = 'light' | 'dark';
/** Every colour is #rrggbb. Written to CSS as --bg, --surface, --on-accent ... */
export interface Palette {
  /** Page background, card background, quieter fill inside a card. */
  bg: string;
  surface: string;
  subtle: string;
  text: string;
  /** Secondary text. Must be readable on bg, surface and subtle. */
  muted: string;
  border: string;
  fieldBg: string;
  fieldText: string;
  /** Accent as a fill, with its text. */
  accent: string;
  onAccent: string;
  /** Accent as text or a link on bg, surface and subtle. */
  link: string;
  resultBg: string;
  resultText: string;
  resultMuted: string;
  /** Primary button. */
  btnBg: string;
  btnText: string;
  /** Selected tab or segment. */
  tabBg: string;
  tabText: string;
  danger: string;
  focus: string;
}
export interface Theme {
  id: ThemeId;
  /** CSS @import targets, installed as @fontsource packages. */
  fonts: string[];
  /** Theme colour first, then five presets. `swatch` is shown in the settings panel. */
  accents: [string, string, string, string, string, string];
  palette: (mode: Mode, accent: string) => Palette;
  /** Extra custom properties that depend on the mode (shadows, gradients). */
  vars?: (mode: Mode, p: Palette) => Record<string, string>;
  /**
   * Only for see-through themes: colours that can lie behind a card, and the card opacity used in the CSS.
   * The contrast test checks text against the card painted over each of them.
   */
  backdrop?: (mode: Mode, accent: string) => { colours: string[]; surfaceAlpha: number };
}
