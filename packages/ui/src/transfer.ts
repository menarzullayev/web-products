import { cleanSettings, savedSettings, setSettings, type Settings } from './settings.ts';
import { cleanFolders, cleanHistory, store, type HistoryEntry } from './store.ts';

export const MAX_BYTES = 2_000_000;
interface Backup {
  settings: Partial<Settings>;
  favourites: string[];
  order: string[];
  folders: string[];
  history: HistoryEntry[];
}
export function exportData(): string {
  const data: Backup = {
    settings: savedSettings(), favourites: store.favourites(), order: store.order(), folders: store.folders(), history: store.history(),
  };
  return JSON.stringify({ format: 'web-products', version: 1, ...data }, null, 2);
}
/** The file is untrusted: size, shape and every field are checked. Returns null when it is not ours. */
export function parseBackup(text: string): Backup | null {
  if (text.length > MAX_BYTES) return null;
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || v.format !== 'web-products' || v.version !== 1) return null;
  const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string' && /^[a-z0-9-]{1,40}$/.test(i)))].slice(0, 200) : []);
  const history = cleanHistory(v.history);
  const folders = cleanFolders([...(Array.isArray(v.folders) ? v.folders : []), ...history.map((e) => e.folder)]);
  return { settings: cleanSettings(v.settings), favourites: ids(v.favourites), order: ids(v.order), folders, history };
}
export function importData(b: Backup): boolean {
  const ok = [store.setFavourites(b.favourites), store.setOrder(b.order), store.setFolders(b.folders), store.setHistory(b.history)];
  return setSettings(b.settings) && ok.every(Boolean);
}
