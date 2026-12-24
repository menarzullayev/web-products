import type { AdNetwork } from '@wp/ui/site/trackers.ts';
import { LANGS, type Lang } from '@wp/ui/settings.ts';
import { contentOf, pageContent } from './content.ts';
import { CALCULATORS, isReviewed, LEGAL, type LegalId } from './manifest.ts';

const env = import.meta.env;
function readAds(): AdNetwork[] {
  if (!env.PUBLIC_ADS) return [];
  const list = JSON.parse(env.PUBLIC_ADS) as AdNetwork[];
  for (const n of list) if (!/^[a-z0-9-]+$/.test(n.id) || typeof n.personalised !== 'boolean' || !n.slots) throw new Error('PUBLIC_ADS: every network needs id (a-z, 0-9, -), personalised and slots');
  // The popunder has its own switch, so banners can run without it
  return env.PUBLIC_POPUNDER === 'on' ? list : list.map((n) => ({ ...n, popunder: undefined }));
}
export const SITE = {
  name: 'SunnyCalculator',
  url: (env.PUBLIC_SITE_URL || 'https://sunnycalculator.pages.dev').replace(/\/$/, ''),
  indexing: env.PUBLIC_INDEXING === 'on',
  email: env.PUBLIC_CONTACT_EMAIL ?? '',
  owner: env.PUBLIC_OWNER_NAME ?? '',
  theme: 'bento',
  verification: {
    'google-site-verification': env.PUBLIC_GOOGLE_VERIFICATION,
    'yandex-verification': env.PUBLIC_YANDEX_VERIFICATION,
    'msvalidate.01': env.PUBLIC_BING_VERIFICATION,
    monetag: env.PUBLIC_MONETAG_VERIFICATION,
  },
  indexNow: env.PUBLIC_INDEXNOW_KEY ?? '',
  trackers: { ga: env.PUBLIC_GA_ID ?? '', cloudflare: env.PUBLIC_CF_BEACON ?? '', ads: readAds() },
};

export type PageId = 'home' | LegalId | (string & {});
export const homePath = (lang: Lang) => (lang === 'en' ? '/' : `/${lang}/`);
export function pathOf(page: PageId, lang: Lang): string {
  if (page === 'home') return homePath(lang);
  const slug = LEGAL.includes(page as LegalId) ? pageContent(lang).legal[page as LegalId].slug : contentOf(page, lang).slug;
  return homePath(lang) + slug;
}
export const isIndexable = (page: PageId, lang: Lang) => isReviewed(lang, page);
/** Versions that search engines may show, for hreflang and the sitemap. */
export const versions = (page: PageId) => LANGS.filter((l) => isIndexable(page, l)).map((lang) => ({ lang, url: SITE.url + pathOf(page, lang) }));
export const allPages = (): PageId[] => ['home', ...CALCULATORS.map((c) => c.id), ...LEGAL];
