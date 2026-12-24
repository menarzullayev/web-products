import type { AdNetwork, AdSize } from '@wp/ui/site/trackers.ts';

/** PUBLIC_ADS as it is written in the variables: `slots` holds the network's own snippet for each size. */
export interface AdSource extends Omit<AdNetwork, 'sizes'> { slots: Partial<Record<AdSize, string>>; adsTxt?: string[] }

/**
 * Ad pages are allowed scripts and an origin of their own, because networks draw into nested frames. On the site's own
 * origin that pair would switch the sandbox off, so the build stops when the two addresses are, or could become, one.
 */
export function readAds(json: string | undefined, adsUrl: string | undefined, siteUrl: string, popunder: boolean): { list: AdSource[]; origin: string } {
  if (!json) return { list: [], origin: '' };
  const list = JSON.parse(json) as AdSource[];
  for (const n of list)
    if (!/^[a-z0-9-]+$/.test(n.id) || typeof n.personalised !== 'boolean' || !n.slots || !Object.keys(n.slots).every((s) => ['box', 'wide', 'tall'].includes(s)))
      throw new Error('PUBLIC_ADS: every network needs id (a-z, 0-9, -), personalised and slots (box 300x250, wide 728x90, tall 160x600)');
  if (!list.length) return { list, origin: '' };
  if (!adsUrl) throw new Error('PUBLIC_ADS needs PUBLIC_ADS_URL, the separate address that serves the ad pages');
  const [ads, site] = [new URL(adsUrl), new URL(siteUrl)];
  if (ads.host === site.host || ads.host.endsWith(`.${site.host}`) || site.host.endsWith(`.${ads.host}`)) throw new Error('PUBLIC_ADS_URL must not be the address of the site or a part of it: an ad could then reach the page');
  // The popunder has its own switch, so banners can run without it
  return { list: popunder ? list : list.map((n) => ({ ...n, popunder: undefined })), origin: ads.origin };
}

/** What a page has to know: the sizes, not the snippets. */
export const publicAds = (list: AdSource[]): AdNetwork[] => list.map(({ id, personalised, popunder, hosts, slots }) => ({ id, personalised, popunder, hosts, sizes: Object.keys(slots) as AdSize[] }));

/** Says whether something was drawn, so that the page shows the place or takes it away. Looks for eight seconds. */
const WATCH = `(function(){var n=0,t=setInterval(function(){
var ok=[].some.call(document.querySelectorAll('iframe,img,video,canvas,object,embed,ins'),function(e){var r=e.getBoundingClientRect();
if(r.width*r.height<2000)return false;if(e.tagName!=='IFRAME')return true;
try{var d=e.contentDocument;return !d||!!(d.body&&d.body.querySelector('iframe,img,video,canvas,object,embed,svg,a'))}catch(x){return true}});
if(ok||++n>32){clearInterval(t);parent.postMessage({ad:ok?'shown':'empty'},'*')}},250)})()`.replace(/\n/g, '');

/** The whole second site: one page for each network and size, and rules that let only our own pages frame them. */
export function adFiles(list: AdSource[], parents: string[]): Record<string, string> {
  const page = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Ad</title><base target="_blank"><style>body{margin:0;overflow:hidden}</style></head><body>${body}</body></html>\n`;
  return {
    ...Object.fromEntries(list.flatMap((n) => Object.entries(n.slots).map(([size, html]) => [`${n.id}-${size}.html`, page(`${html}<script>${WATCH}</script>`)]))),
    '404.html': page(''),
    'robots.txt': 'User-agent: *\nDisallow: /\n',
    _headers: `/*
  Content-Security-Policy: frame-ancestors ${parents.join(' ')}
  Permissions-Policy: autoplay=(), camera=(), display-capture=(), geolocation=(), microphone=(), midi=(), payment=(), usb=()
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
`,
  };
}
