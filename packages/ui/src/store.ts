import type { Raw } from '@wp/calc';
import { storage } from './settings.ts';
import { cleanValues, MAX_VALUE } from './values.ts';

const LIMIT = 50;
export const MAX = { name: 80, note: 300, folder: 40, entries: 2000, folders: 50 };

export interface HistoryEntry {
  id: string;
  calc: string;
  lang: string;
  at: number;
  /** Canonical inputs (point decimals), plus `_units`. */
  values: Raw;
  /** The result as it was shown. */
  shown: string;
  name?: string;
  note?: string;
  folder?: string;
}

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);

export function cleanHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(0, MAX.entries).flatMap((e: Record<string, unknown> | null) => {
    if (!e || typeof e !== 'object' || !isId(e.id) || seen.has(e.id) || !isId(e.calc) || !/^[a-z]{2}$/.test(String(e.lang))) return [];
    if (typeof e.at !== 'number' || !Number.isFinite(e.at) || !str(e.shown, MAX_VALUE)) return [];
    seen.add(e.id);
    const entry: HistoryEntry = { id: e.id, calc: e.calc, lang: e.lang as string, at: e.at, values: cleanValues(e.values), shown: e.shown };
    if (str(e.name, MAX.name) && e.name) entry.name = e.name;
    if (str(e.note, MAX.note) && e.note) entry.note = e.note;
    if (str(e.folder, MAX.folder) && e.folder) entry.folder = e.folder;
    return [entry];
  });
}
const cleanIds = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter(isId))].slice(0, 200) : []);
export const cleanFolders = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => str(x, MAX.folder) && x.trim()) as string[])].slice(0, MAX.folders) : [];

/** Newest first. Entries in a folder never count towards the limit. */
export function trimHistory(list: HistoryEntry[]): HistoryEntry[] {
  let loose = 0;
  return list.filter((e) => e.folder || ++loose <= LIMIT);
}

const changed = (what: string, ok: boolean) => {
  window.dispatchEvent(new CustomEvent('wp:store', { detail: what }));
  return ok;
};
export const store = {
  favourites: () => cleanIds(storage.get('wp.fav')),
  setFavourites: (v: string[]) => changed('fav', storage.set('wp.fav', v)),
  order: () => cleanIds(storage.get('wp.order')),
  setOrder: (v: string[]) => changed('order', storage.set('wp.order', v)),
  history: () => cleanHistory(storage.get('wp.history')),
  setHistory: (v: HistoryEntry[]) => changed('history', storage.set('wp.history', trimHistory(v))),
  folders: () => cleanFolders(storage.get('wp.folders')),
  setFolders: (v: string[]) => changed('folders', storage.set('wp.folders', v)),
  start: () => {
    const v = storage.get('wp.start');
    return isId(v) ? v : '';
  },
  setStart: (v: string) => changed('start', storage.set('wp.start', v)),
  clearLast: () => storage.set('wp.last', {}),
};

/** Health calculators never reach this point: see Calculator.tsx. */
export function remember(entry: Omit<HistoryEntry, 'at'>) {
  const list = store.history();
  // An entry the visitor named or filed is theirs: a later correction becomes an entry of its own
  let { id } = entry;
  for (let old; (old = list.find((e) => e.id === id)) && (old.name || old.note || old.folder); id += 'b')
    if (JSON.stringify(old.values) === JSON.stringify(entry.values)) return;
  store.setHistory([{ ...entry, id, at: Date.now() }, ...list.filter((e) => e.id !== id)]);
}
