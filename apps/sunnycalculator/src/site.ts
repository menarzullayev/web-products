import { LANGS, type Lang } from '@wp/ui/settings.ts';
import { publicAds, readAds } from './ads.ts';
import { contentOf, pageContent } from './content.ts';
import { CALCULATORS, isReviewed, LEGAL, type LegalId } from './manifest.ts';

const env = import.meta.env;
const url = (env.PUBLIC_SITE_URL || 'https://sunnycalculator.pages.dev').replace(/\/$/, '');
const ads = readAds(env.PUBLIC_ADS, env.PUBLIC_ADS_URL, url, env.PUBLIC_POPUNDER === 'on');
export const SITE = {
  name: 'SunnyCalculator',
  url,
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
  trackers: { ga: env.PUBLIC_GA_ID ?? '', cloudflare: env.PUBLIC_CF_BEACON ?? '', ads: publicAds(ads.list), adsOrigin: ads.origin },
  adsTxt: ads.list.flatMap((n) => n.adsTxt ?? []),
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
