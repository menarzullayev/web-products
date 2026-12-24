import type { APIRoute } from 'astro';
import { LANGS, type Lang } from '@wp/ui/settings.ts';
import { pageContent } from '../content.ts';
import { SITE } from '../site.ts';

export const getStaticPaths = () => LANGS.map((lang) => ({ params: { lang } }));
export const GET: APIRoute = ({ params }) => {
  const lang = params.lang as Lang;
  return Response.json({
    id: '/', name: SITE.name, short_name: 'Sunny', description: pageContent(lang).home.description, lang,
    start_url: `/start?l=${lang}`, scope: '/', display: 'standalone', background_color: '#f8f5ec', theme_color: '#ffd644',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  });
};
