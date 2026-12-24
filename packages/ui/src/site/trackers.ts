import { h, render } from 'preact';
import type { Lang } from '../settings.ts';
import { storage } from '../settings.ts';
import type { Labels } from '../calculator/text.ts';

/** One ad network. `slots` holds the network's own snippet per slot; it runs in a sandboxed frame. */
export interface AdNetwork {
  id: string;
  /** Uses personal data, so it is skipped after a refusal or a Global Privacy Control signal. */
  personalised: boolean;
  slots: Record<string, string>;
  popunder?: string;
  /** Further addresses that a script of the popunder loads from; the security policy blocks all others. */
  hosts?: string[];
  adsTxt?: string[];
}
export interface TrackerConfig { ga: string; cloudflare: string; ads: AdNetwork[] }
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
  if (d.ask) return showChoices(lang);
  if (cfg.ga && d.stats) analytics(cfg.ga, lang);
  const networks = d.ads === 'none' || !navigator.onLine ? [] : cfg.ads.filter((n) => d.ads === 'all' || !n.personalised);
  fillSlots(networks);
}

function script(src: string, attrs: Record<string, string> = {}) {
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.head.append(s);
}

function fillSlots(networks: AdNetwork[]) {
  for (const box of document.querySelectorAll<HTMLElement>('[data-ad-slot]')) {
    const able = networks.filter((n) => n.slots[box.dataset.adSlot!]);
    const chosen = able[Math.floor(Math.random() * able.length)];
    if (!chosen) {
      // The space stays reserved, so nothing on the page moves
      box.style.visibility = 'hidden';
      continue;
    }
    const frame = document.createElement('iframe');
    // No same-origin and no top navigation: an ad cannot read the page, cover it or take over the Back button
    frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    frame.title = box.dataset.adLabel ?? '';
    frame.width = '300';
    frame.height = '250';
    // A page of its own: a srcdoc frame would inherit the strict policy of this page
    frame.src = `/ad/${chosen.id}-${box.dataset.adSlot!}`;
    box.querySelector('.ad-box')!.replaceChildren(frame);
    box.dataset.network = chosen.id;
  }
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
