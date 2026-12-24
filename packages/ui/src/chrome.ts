import { h, render } from 'preact';
import type { PanelProps, View } from './panel/Panel.tsx';
import { getSettings, track } from './settings.ts';
import { reportErrors } from './site/errors.ts';
import type { TrackerConfig } from './site/trackers.ts';
import { store } from './store.ts';

type Page = Pick<PanelProps, 'lang' | 'languages'> & { index: string; trackers: TrackerConfig };

/** Header, panels, stars and shortcuts. Loaded after the calculator works. */
export function chrome() {
  const page = JSON.parse(document.getElementById('page-data')!.textContent!) as Page;
  const open = async (view: View) => {
    const strings = import.meta.glob<{ default: Record<string, string> }>('./i18n/panel.*.json');
    const [{ Panel }, text, index] = await Promise.all([
      import('./panel/Panel.tsx'),
      strings[`./i18n/panel.${page.lang}.json`]!(),
      fetch(page.index).then((r) => r.json()),
    ]);
    document.getElementById('panel-host')?.remove();
    const host = Object.assign(document.createElement('div'), { id: 'panel-host' });
    document.body.append(host);
    const close = () => {
      render(null, host);
      host.remove();
    };
    render(h(Panel, { view, lang: page.lang, languages: page.languages, strings: text.default, index, onClose: close }), host);
  };
  document.addEventListener('click', (e) => {
    const el = e.target as Element;
    const opener = el.closest<HTMLElement>('[data-open]');
    if (opener) {
      e.preventDefault();
      open(opener.dataset.open as View).catch(() => {
        // The language link still works without the panel
        if (opener instanceof HTMLAnchorElement) location.assign(opener.href);
      });
    }
    if (el.closest('[data-privacy]')) import('./site/trackers.ts').then((m) => m.showChoices(page.lang)).catch(() => {});
    const star = el.closest<HTMLElement>('[data-star]');
    if (star) {
      const id = star.dataset.star!;
      const fav = store.favourites();
      store.setFavourites(fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id]);
      track('favourite', { calculator: id });
      stars();
    }
    const mail = el.closest<HTMLElement>('[data-mail]');
    if (mail) {
      const address = decode(mail);
      if (mail.dataset.subject) location.href = `mailto:${address}?subject=${encodeURIComponent(mail.dataset.subject)}`;
      else {
        const link = Object.assign(document.createElement('a'), { href: `mailto:${address}`, textContent: address });
        mail.replaceWith(link);
        link.focus();
      }
    }
    const mailCopy = el.closest<HTMLElement>('[data-mail-copy]');
    if (mailCopy) mailCopy.dataset.copy = decode(mailCopy.parentElement!.querySelector<HTMLElement>('[data-mail]')!);
    const copy = el.closest<HTMLElement>('[data-copy]');
    if (copy) {
      if (copy.dataset.event) track('embed_copy', { calculator: copy.dataset.event });
      navigator.clipboard?.writeText(copy.dataset.copy!).then(() => {
        const before = copy.textContent;
        copy.textContent = copy.dataset.done!;
        setTimeout(() => (copy.textContent = before), 1500);
      }, () => {});
    }
  });
  helpful();
  document.querySelector('.embed-code')?.addEventListener('toggle', (e) => {
    const form = (e.target as HTMLElement).querySelector('form')!;
    import('./site/embed.ts').then((m) => m.embedForm(form)).catch(() => {});
  }, { once: true });
  stars();
  window.addEventListener('wp:store', stars);
  document.addEventListener('keydown', (e) => shortcut(e, () => open('search').catch(() => {})));
  document.documentElement.dataset.chrome = 'ready';
  background(page);
}

/** Asked only when the answer may be counted: analytics is on and allowed. */
function helpful() {
  const box = document.querySelector<HTMLElement>('[data-helpful]');
  if (!box) return;
  const show = () => (box.hidden = false);
  if (document.documentElement.dataset.stats) show();
  window.addEventListener('wp:stats', show);
  box.addEventListener('click', (e) => {
    const answer = (e.target as Element).closest<HTMLElement>('[data-answer]')?.dataset.answer;
    if (!answer) return;
    track('helpful', { calculator: box.dataset.helpful!, answer });
    const thanks = box.querySelector<HTMLElement>('[data-thanks]')!;
    thanks.textContent = thanks.dataset.thanks!;
    box.querySelector('.result-actions')!.remove();
  });
}

const decode = (el: HTMLElement) => atob([...el.dataset.mail!].reverse().join(''));

function stars() {
  const fav = store.favourites();
  for (const el of document.querySelectorAll<HTMLElement>('[data-star]')) {
    const on = fav.includes(el.dataset.star!);
    el.setAttribute('aria-pressed', String(on));
    el.setAttribute('aria-label', (on ? el.dataset.on : el.dataset.off)!);
  }
}

function shortcut(e: KeyboardEvent, search: () => void) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || getSettings().shortcuts !== 'on') return;
  const at = e.target as HTMLElement;
  // Never while the visitor types, and never over an open panel
  if (at.closest?.('input, textarea, select, dialog, [contenteditable]')) return;
  const input = document.querySelector<HTMLInputElement>('#calculator .field-input');
  if (e.key === '/') search();
  else if (e.key === 'Escape') window.dispatchEvent(new Event('wp:reset'));
  else if (input && (/^\d$/.test(e.key) || (/^[(.,]$/.test(e.key) && input.closest('[data-kind=expr]')))) {
    input.focus();
    if (input.matches('input:not([type=date], [type=time]), textarea')) {
      const expr = input.closest('[data-kind=expr]');
      input.value = expr && !('fresh' in input.dataset) ? input.value + e.key : e.key;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else if (input && e.key === 'Enter' && !at.closest?.('a, button, summary')) {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  } else return;
  e.preventDefault();
}

/** Everything the calculator does not need. A failure here never reaches the visitor. */
function background(page: Page) {
  // <hash>.name.pages.dev is a preview or an old version: nothing is counted or advertised there
  const { ga, cloudflare, ads } = /^[\w-]+\.[\w-]+\.pages\.dev$/.test(location.hostname) ? { ga: '', cloudflare: '', ads: [] } : page.trackers;
  if (ga) reportErrors();
  if (ga || cloudflare || ads.length) import('./site/trackers.ts').then((m) => m.startTrackers(page.trackers, page.lang)).catch(() => {});
  const cards = document.getElementById('cards');
  if (cards) import('./site/home.ts').then((m) => m.startHome(cards)).catch(() => {});
  window.addEventListener('appinstalled', () => track('install'));
  if ('serviceWorker' in navigator)
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((r) => r.active!.postMessage({ lang: page.lang, loaded: performance.getEntriesByType('resource').map((e) => e.name) }))
      .catch(() => {});
}
