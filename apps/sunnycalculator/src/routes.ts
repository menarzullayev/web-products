import { LANGS, type Lang } from '@wp/ui/languages.ts';
import { contentOf, pageContent } from './content.ts';
import { CALCULATORS, LEGAL } from './manifest.ts';

/** Slugs of one language: calculators and legal pages. */
export const slugs = (lang: Lang) => [
  ...CALCULATORS.map((c) => ({ slug: contentOf(c.id, lang).slug, id: c.id, legal: false })),
  ...LEGAL.map((id) => ({ slug: pageContent(lang).legal[id].slug, id, legal: true })),
];
export const OTHER_LANGS = LANGS.filter((l) => l !== 'en');
