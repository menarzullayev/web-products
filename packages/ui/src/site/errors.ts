import { track } from '../settings.ts';

const KEY = 'wp.errors';
const LIMIT = 5;
/** Only the family: a full user agent or a version could help to recognise one visitor. */
export function browserFamily(ua: string): string {
  for (const [name, mark] of [['Edge', /Edg/], ['Opera', /OPR|Opera/], ['Samsung', /SamsungBrowser/], ['Yandex', /YaBrowser/], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]] as const) if (mark.test(ua)) return name;
  return 'Other';
}
/** The class of the error, never its message: a message can contain what was typed. */
export function errorType(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  return /^[A-Z][A-Za-z]{2,29}$/.test(name) ? name : 'Error';
}

/** Tells analytics that something broke. Each kind once per calculator, five at most in one visit. */
export function reportErrors() {
  const calculator = document.querySelector<HTMLElement>('.calc')?.dataset.calc ?? 'none';
  const send = (e: unknown) => {
    // Before analytics may run nothing is counted and nothing is kept for later
    if (!document.documentElement.dataset.stats) return;
    const error = errorType(e);
    let sent: string[] = [];
    try {
      sent = (sessionStorage.getItem(KEY) ?? '').split(',').filter(Boolean);
      if (sent.length >= LIMIT || sent.includes(`${calculator}:${error}`)) return;
      sessionStorage.setItem(KEY, [...sent, `${calculator}:${error}`].join());
    } catch {
      // Without a place to count, repeats could not be limited
      return;
    }
    track('page_error', { calculator, error, browser: browserFamily(navigator.userAgent) });
  };
  // Errors of ads, extensions and other foreign scripts say nothing about this site
  window.addEventListener('error', (e) => e.error && e.filename.startsWith(location.origin) && send(e.error));
  window.addEventListener('unhandledrejection', (e) => e.reason instanceof Error && (e.reason.stack ?? '').includes(location.origin) && send(e.reason));
}
