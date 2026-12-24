import type { APIRoute } from 'astro';
import { allPages, SITE, versions } from '../site.ts';

/** Only reviewed pages, and nothing while the site is closed to search engines. */
export const GET: APIRoute = () => {
  const urls = SITE.indexing ? allPages().flatMap((p) => {
    const all = versions(p);
    const links = all.length > 1 ? [...all, { lang: 'x-default', url: all[0]!.url }].map((a) => `<xhtml:link rel="alternate" hreflang="${a.lang}" href="${a.url}"/>`).join('') : '';
    return all.map((v) => `<url><loc>${v.url}</loc>${links}</url>`);
  }) : [];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
};
