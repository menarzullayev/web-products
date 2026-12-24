import { h, render } from 'preact';
import type { Lang } from '../settings.ts';
import { storage } from '../settings.ts';
import type { Labels } from '../calculator/text.ts';

export type AdSize = 'box' | 'wide' | 'tall';
const SIZES: Record<AdSize, [number, number]> = { box: [300, 250], wide: [728, 90], tall: [160, 600] };
/** One ad network. Its snippets are on another site; the page knows only which sizes there are. */
export interface AdNetwork {
  id: string;
  /** Uses personal data, so it is skipped after a refusal or a Global Privacy Control signal. */
  personalised: boolean;
  sizes: AdSize[];
  popunder?: string;
  /** Further addresses that a script of the popunder loads from; the security policy blocks all others. */
  hosts?: string[];
}
export interface TrackerConfig { ga: string; cloudflare: string; ads: AdNetwork[]; adsOrigin: string }
interface Choice { ads: boolean; stats: boolean }

const CONSENT_COUNTRIES = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' ');
const KEY = 'wp.consent';

function savedChoice(): Choice | null {
  const v = storage.get(KEY) as Partial<Choice> | null;
  return v && typeof v.ads === 'boolean' && typeof v.stats === 'boolean' ? { ads: v.ads, stats: v.stats } : null;
}
/** Cloudflare answers with the visitor's country. Anything unclear counts as "consent needed". */
export async function needsConsent(): Promise<boolean> {
  try {
    const r = await fetch('/cdn-cgi/trace', { signal: AbortSignal.timeout(3000) });
    const country = r.ok ? /^loc=([A-Z]{2})$/m.exec(await r.text())?.[1] : undefined;
    return !country || country === 'XX' || country === 'T1' || CONSENT_COUNTRIES.includes(country);
  } catch {
    return true;
  }
}
const gpc = () => (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

/** What may load. `null` choice in a consent region means: nothing yet, ask first. */
export function decide(needs: boolean, choice: Choice | null, signal: boolean) {
  if (needs) return { stats: choice?.stats ?? false, ads: choice?.ads && !signal ? 'all' : 'none', ask: !choice && !signal } as const;
  return { stats: choice?.stats ?? true, ads: signal || choice?.ads === false ? 'basic' : 'all', ask: false } as const;
}

export async function startTrackers(cfg: TrackerConfig, lang: Lang) {
  if (cfg.cloudflare) script('https://static.cloudflareinsights.com/beacon.min.js', { 'data-cf-beacon': JSON.stringify({ token: cfg.cloudflare }) });
  if (!cfg.ga && !cfg.ads.length) return;
  const d = decide(await needsConsent(), savedChoice(), gpc());
  if (d.ask) {
    fillPlaces([], '');
    return showChoices(lang);
  }
  if (cfg.ga && d.stats) analytics(cfg.ga, lang);
  const networks = d.ads === 'none' || !navigator.onLine ? [] : cfg.ads.filter((n) => d.ads === 'all' || !n.personalised);
  fillPlaces(networks, cfg.adsOrigin);
}

function script(src: string, attrs: Record<string, string> = {}) {
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.head.append(s);
}

/** Takes a place away. Below the screen it goes completely; on the screen its space stays, so nothing moves. */
function empty(place: HTMLElement) {
  place.querySelector('iframe')?.remove();
  delete place.dataset.shown;
  if (place.getBoundingClientRect().top > innerHeight) place.hidden = true;
}

function fillPlaces(networks: AdNetwork[], origin: string) {
  const waiting = new Map<Window, HTMLElement>();
  window.addEventListener('message', (e: MessageEvent<{ ad?: string } | null>) => {
    const place = e.origin === origin && waiting.get(e.source as Window);
    if (!place || !e.data?.ad) return;
    waiting.delete(e.source as Window);
    if (e.data.ad === 'shown') place.dataset.shown = '';
    else empty(place);
  });
  const fill = (place: HTMLElement) => {
    const size = 'adWide' in place.dataset && matchMedia('(min-width: 1000px)').matches ? 'wide' : (place.dataset.ad as AdSize);
    const able = networks.filter((n) => n.sizes.includes(size));
    const chosen = able[Math.floor(Math.random() * able.length)];
    if (!chosen) return empty(place);
    const frame = document.createElement('iframe');
    // Scripts and an origin of its own, which is not ours: the ad can draw into its nested frames, but cannot read the
    // page, cover it, move it or take over the Back button. The build refuses an ad address on this site
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    frame.setAttribute('allow', "autoplay 'none'");
    frame.title = place.dataset.adLabel ?? '';
    [frame.width, frame.height] = SIZES[size].map(String) as [string, string];
    frame.src = `${origin}/${chosen.id}-${size}`;
    place.querySelector('.ad-box')!.replaceChildren(frame);
    place.dataset.network = chosen.id;
    waiting.set(frame.contentWindow!, place);
    // A blocked or silent network never answers
    setTimeout(() => waiting.delete(frame.contentWindow!) && empty(place), 12_000);
  };
  const places = document.querySelectorAll<HTMLElement>('[data-ad]');
  // A place hidden on this kind of screen never comes near, so it never loads
  const near = new IntersectionObserver((list) => {
    for (const { isIntersecting, target } of list)
      if (isIntersecting) {
        near.unobserve(target);
        fill(target as HTMLElement);
      }
  }, { rootMargin: '600px 0px' });
  for (const p of places) if (networks.length) near.observe(p); else empty(p);
  const pop = networks.find((n) => n.popunder);
  const day = new Date().toDateString();
  // Only when the mark can be saved; otherwise it would open on every page
  if (pop && storage.get('wp.pop') !== day && storage.set('wp.pop', day)) script(pop.popunder!);
}

function analytics(id: string, lang: Lang) {
  const w = window as unknown as { dataLayer: unknown[]; gtag: (...a: unknown[]) => void };
  w.dataLayer ??= [];
  // gtag.js reads `arguments` objects, not arrays
  w.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  const page = { page_location: location.origin + location.pathname, page_title: document.title, language: lang };
  w.gtag('js', new Date());
  // This also sends the one page_view, with the address from `page`. Google does so even when told not to, so an event of our own counted every visit twice
  w.gtag('config', id, { ...page, allow_google_signals: !gpc(), allow_ad_personalization_signals: false });
  script(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
  document.documentElement.dataset.stats = 'on';
  window.dispatchEvent(new Event('wp:stats'));
  const sent = new Set<string>();
  window.addEventListener('wp:event', (e) => {
    const { name, params } = (e as CustomEvent<{ name: string; params: Record<string, string> }>).detail;
    const once = `${name}:${params.calculator}`;
    if (name === 'calculate' && sent.has(once)) return;
    sent.add(once);
    const { calculator, theme, setting, answer, error, browser } = params;
    w.gtag('event', name, { ...page, calculator, theme: theme ?? document.documentElement.dataset.theme, setting, answer, error, browser });
  });
}

/** Two equal buttons first; separate switches for those who want them. */
export async function showChoices(lang: Lang) {
  const files = import.meta.glob<{ default: Labels }>('../i18n/consent.*.json');
  const t = (await files[`../i18n/consent.${lang}.json`]!()).default;
  document.getElementById('consent')?.remove();
  const host = Object.assign(document.createElement('div'), { id: 'consent' });
  document.body.append(host);
  const before = savedChoice();
  const save = (c: Choice) => {
    storage.set(KEY, c);
    render(null, host);
    host.remove();
    // A reload is the only sure way to stop scripts that already run, and it also starts the allowed ones
    if (before?.ads !== c.ads || before?.stats !== c.stats) location.reload();
  };
  const box = (name: string, label: string, on: boolean) => h('label', { class: 'link-row' }, h('input', { type: 'checkbox', name, defaultChecked: on }), h('span', null, ` ${label}`));
  render(
    h('form', {
      class: 'banner', role: 'region', 'aria-label': t.title,
      onSubmit: (e: SubmitEvent) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget as HTMLFormElement);
        save({ ads: d.has('ads'), stats: d.has('stats') });
      },
    },
      h('strong', null, t.title), h('p', null, t.text),
      h('div', { class: 'banner-actions' },
        h('button', { type: 'button', class: 'btn btn-primary', 'data-consent': 'accept', onClick: () => save({ ads: true, stats: true }) }, t.accept),
        h('button', { type: 'button', class: 'btn btn-primary', 'data-consent': 'refuse', onClick: () => save({ ads: false, stats: false }) }, t.refuse)),
      h('details', null, h('summary', null, t.choose), box('stats', t.stats!, before?.stats ?? false), box('ads', t.ads!, before?.ads ?? false),
        h('button', { class: 'btn', 'data-consent': 'save' }, t.save)),
    ),
    host,
  );
}
