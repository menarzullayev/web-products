import type { NumberFormat, Prefs, UnitSystem } from '@wp/calc';
import { THEME_IDS } from '@wp/themes';
import { CURRENCIES, LANGUAGES, type Lang } from './languages.ts';

export { LANGS, scaleOf, type Lang } from './languages.ts';

/** Allowed values per setting. The first one is the default ("auto" = follows the language or site). */
export const SETTINGS = {
  theme: ['auto', ...THEME_IDS],
  mode: ['system', 'light', 'dark'],
  accent: ['0', '1', '2', '3', '4', '5'],
  text: ['normal', 'large', 'xlarge'],
  density: ['comfortable', 'compact'],
  units: ['auto', 'metric', 'imperial'],
  format: ['auto', 'point', 'space', 'comma'],
  decimals: ['auto', '0', '2', '4', '6'],
  currency: ['auto', ...Object.keys(CURRENCIES)],
  shortcuts: ['on', 'off'],
  motion: ['system', 'on', 'off'],
  contrast: ['system', 'on', 'off'],
  sound: ['off', 'on'],
  vibration: ['off', 'on'],
  remember: ['on', 'off'],
} as const satisfies Record<string, readonly string[]>;
export type SettingName = keyof typeof SETTINGS;
export type Settings = Record<SettingName, string>;

const KEY = 'wp.settings';
export const DEFAULTS = Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v[0]])) as Settings;

/** Keeps known names with known values; anything else is dropped. */
export function cleanSettings(value: unknown): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (value && typeof value === 'object')
    for (const name of Object.keys(SETTINGS) as SettingName[]) {
      const v = (value as Record<string, unknown>)[name];
      if (typeof v === 'string' && (SETTINGS[name] as readonly string[]).includes(v)) out[name] = v;
    }
  return out;
}

/** localStorage can be blocked, full or corrupted; the calculator must not notice. */
export const storage = {
  get(key: string): unknown {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  works(): boolean {
    try {
      localStorage.setItem('wp.test', '1');
      localStorage.removeItem('wp.test');
      return true;
    } catch {
      return false;
    }
  },
};

/** Set by the boot script: a shared link or an embed applies to this visit only. */
interface BootState { over: Partial<Settings>; themes: Record<string, string>; theme: string; embed: boolean }
declare global {
  interface Window { __wp?: BootState }
}
const boot = (): BootState => (window.__wp ??= { over: {}, themes: {}, theme: 'bento', embed: false });

let memory: Partial<Settings> | null = null;
/** What the visitor chose themself, without this visit's overrides. */
export function savedSettings(): Settings {
  if (boot().embed) return { ...DEFAULTS, ...memory };
  return { ...DEFAULTS, ...cleanSettings(storage.get(KEY)), ...memory };
}
export const getSettings = (): Settings => ({ ...savedSettings(), ...boot().over });

export function setSettings(change: Partial<Settings>): boolean {
  const next = { ...savedSettings(), ...change };
  for (const k of Object.keys(change) as SettingName[]) delete boot().over[k];
  const kept = boot().embed ? true : storage.set(KEY, next);
  memory = kept && !boot().embed ? null : next;
  applySettings();
  window.dispatchEvent(new Event('wp:settings'));
  for (const name of Object.keys(change))
    track(name === 'theme' ? 'theme_change' : 'setting_change', name === 'theme' ? { theme: change.theme! } : { setting: name });
  return kept;
}
export function resetSettings() {
  memory = null;
  boot().over = {};
  setSettings(DEFAULTS);
}
export function overrideSettings(over: Partial<Settings>) {
  Object.assign(boot().over, over);
}

const media = (q: string) => matchMedia(q).matches;
export const isOn = (value: string, query: string) => (value === 'system' ? media(query) : value === 'on');

/** Same attributes as the boot script, for changes after the page has loaded. */
export function applySettings() {
  const s = getSettings();
  const b = boot();
  const el = document.documentElement;
  const theme = s.theme === 'auto' ? b.theme : s.theme;
  const dark = s.mode === 'system' ? media('(prefers-color-scheme: dark)') : s.mode === 'dark';
  const set = {
    mode: dark ? 'dark' : 'light',
    accent: s.accent,
    text: s.text,
    density: s.density,
    contrast: isOn(s.contrast, '(prefers-contrast: more)') ? 'high' : 'normal',
    motion: isOn(s.motion, '(prefers-reduced-motion: reduce)') ? 'reduced' : 'full',
  };
  Object.assign(el.dataset, set);
  const link = document.getElementById('theme-css') as HTMLLinkElement | null;
  const href = b.themes[theme];
  if (link && href && link.getAttribute('href') !== href) {
    // The old theme stays until the new file is ready, so the page is never unstyled
    const next = link.cloneNode() as HTMLLinkElement;
    next.href = href;
    next.onload = () => {
      link.remove();
      el.dataset.theme = theme;
    };
    next.onerror = () => next.remove();
    link.id = '';
    link.after(next);
  } else el.dataset.theme = theme;
}

export function prefsFor(lang: Lang, s: Settings): Prefs {
  const d = LANGUAGES[lang];
  return {
    lang,
    units: (s.units === 'auto' ? d.units : s.units) as UnitSystem,
    format: (s.format === 'auto' ? d.format : s.format) as NumberFormat,
    decimals: s.decimals as Prefs['decimals'],
    currency: s.currency === 'auto' ? d.currency : s.currency,
  };
}

export type EventName = 'calculate' | 'share' | 'export' | 'favourite' | 'theme_change' | 'setting_change' | 'install' | 'embed_copy' | 'helpful' | 'page_error';
/** Analytics listens to this. Only names may be passed: calculator, language, theme, setting, error class, browser family. */
export function track(name: EventName, params: Partial<Record<'calculator' | 'theme' | 'setting' | 'answer' | 'error' | 'browser', string>> = {}) {
  window.dispatchEvent(new CustomEvent('wp:event', { detail: { name, params } }));
}

/** Touch and key feedback. Both are off by default. */
let audio: AudioContext | undefined;
export function feedback() {
  const s = getSettings();
  if (s.vibration === 'on') navigator.vibrate?.(8);
  if (s.sound !== 'on' || !window.AudioContext) return;
  audio ??= new AudioContext();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 660;
  gain.gain.setValueAtTime(0.05, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.05);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.05);
}
