/** Safe for the browser bundle: names only. The definitions live in ./themes and are used at build time. */
export const THEME_IDS = ['bento', 'swiss', 'sunny', 'dark', 'neubrutalism', 'hardware', 'editorial', 'native', 'soft', 'glass'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
