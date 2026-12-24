import type { APIRoute } from 'astro';
import { SITE } from '../site.ts';

/** Same configuration as the ad slots. */
export const GET: APIRoute = () => new Response(`${SITE.trackers.ads.flatMap((n) => n.adsTxt ?? []).join('\n') || '# No ad networks'}\n`);
