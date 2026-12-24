import type { APIRoute } from 'astro';
import { LANGS, type Lang } from '@wp/ui/settings.ts';
import { contentOf } from '../content.ts';
import { CALCULATORS } from '../manifest.ts';
import { pathOf } from '../site.ts';

/** Names for search, history and the start page setting. */
export const getStaticPaths = () => LANGS.map((lang) => ({ params: { lang } }));
export const GET: APIRoute = ({ params }) => {
  const lang = params.lang as Lang;
  return Response.json(
    CALCULATORS.map(({ id }) => {
      const [c, en] = [contentOf(id, lang), contentOf(id, 'en')];
      const words = lang === 'en' ? c.search : [...c.search, en.name, ...en.search];
      return { id, name: c.name, tag: c.tag, url: pathOf(id, lang), words: words.join(' ') };
    }),
  );
};
