import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withFallbacks } from './fallback.ts';
import { highContrast } from './pairs.ts';
import { skyVars } from './sky.ts';
import { THEMES } from './registry.ts';
import type { Mode, Theme } from './types.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** One stylesheet: fonts, colours for every mode, accent and contrast, then the theme's own CSS. */
export function themeCss(theme: Theme): string {
  const css = theme.fonts.map((f) => `@import '${f}';`);
  let written: Record<string, string> = {};
  const block = (selector: string, vars: Record<string, string>, base: Record<string, string>) => {
    const diff = Object.entries(vars).filter(([k, v]) => base[k] !== v);
    if (diff.length) css.push(`${selector}{${diff.map(([k, v]) => `--${kebab(k)}:${v}`).join(';')}}`);
  };
  for (const mode of ['light', 'dark'] as Mode[]) {
    const root = mode === 'light' ? ':root' : ':root[data-mode=dark]';
    const all = (accent: string, high = false) => {
      const p = theme.palette(mode, accent);
      const q = high ? highContrast(p, mode) : p;
      return { ...q, ...theme.vars?.(mode, q), ...(high ? {} : skyVars(theme, mode, accent, p)) } as Record<string, string>;
    };
    const base = all(theme.accents[0]);
    block(root, base, written);
    css.push(`${root}{color-scheme:${mode}}`);
    written = base;
    theme.accents.slice(1).forEach((a, i) => block(`${root === ':root' ? ':root:not([data-mode=dark])' : root}[data-accent="${i + 1}"]`, all(a), base));
    // :root:root wins over every accent block
    block(`:root:root[data-contrast=high]${mode === 'dark' ? '[data-mode=dark]' : ':not([data-mode=dark])'}`, all(theme.accents[0], true), {});
    theme.accents.slice(1).forEach((a, i) =>
      block(`:root:root[data-contrast=high]${mode === 'dark' ? '[data-mode=dark]' : ':not([data-mode=dark])'}[data-accent="${i + 1}"]`, all(a, true), all(theme.accents[0], true)));
  }
  css.push(withFallbacks(readFileSync(`${here}themes/${theme.id}.css`, 'utf8')));
  return css.join('\n');
}

export function buildThemes() {
  mkdirSync(`${here}../generated`, { recursive: true });
  for (const t of THEMES) writeFileSync(`${here}../generated/${t.id}.css`, themeCss(t));
  writeFileSync(`${here}../generated/accents.json`, JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, t.accents]))));
}
