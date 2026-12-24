import type { APIRoute } from 'astro';
import { SITE } from '../site.ts';

// Crawling stays allowed while indexing is off: a blocked page could not show its noindex
export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n${SITE.indexing ? `\nSitemap: ${SITE.url}/sitemap.xml\n` : ''}`);
