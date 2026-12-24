import type { APIRoute } from 'astro';
import { SITE } from '../site.ts';

/** IndexNow asks for this file as proof that the sender of a list of pages owns the site. */
export const getStaticPaths = () => (SITE.indexNow ? [{ params: { key: SITE.indexNow } }] : []);
export const GET: APIRoute = () => new Response(SITE.indexNow);
