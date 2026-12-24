export interface IndexItem {
  id: string;
  name: string;
  tag: string;
  url: string;
  /** Other words people use for it, in the language of the page and in English. */
  words?: string;
}

const UZ_CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', ъ: '', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};
const latin = (s: string) =>
  s.replace(/(^|[^а-яёўқғҳ]|[аеёиоуўэюяъь])е/g, '$1ye').replace(/е/g, 'e').replace(/[а-яёўқғҳ]/g, (c) => UZ_CYRILLIC[c] ?? c);

/** Letters only: no case, accents or apostrophes of any style. Uzbek typed in Cyrillic becomes Latin. */
export function plain(s: string, lang = ''): string {
  s = s.toLowerCase();
  if (lang === 'uz') s = latin(s);
  return s.normalize('NFD').replace(/[\u0300-\u036f'`‘’ʻʼ´]/g, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
}

/** Edits between two words, a swap of neighbours counts once. Stops above `limit`. */
export function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, before[j - 2]! + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length]!;
}

/** 0 = no match; higher is better. */
function matchWord(q: string, words: string[]): number {
  let best = 0;
  const limit = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  for (const w of words) {
    const s = w === q ? 6 : w.startsWith(q) ? 5 : q.length > 2 && w.includes(q) ? 3 : 0;
    if (s > best) best = s;
    else if (!best && limit && Math.min(distance(q, w, limit), distance(q, w.slice(0, q.length), limit)) <= limit) best = 1;
  }
  return best;
}

/** Calculators for what was typed, best first: names before other words, exact before misspelt. */
export function search(index: IndexItem[], query: string, lang = ''): IndexItem[] {
  const words = plain(query, lang).split(' ').filter(Boolean);
  if (!words.length) return index;
  const scored = index.map((item) => {
    const parts = [item.name, item.words ?? '', item.tag].map((s) => plain(s, lang).split(' '));
    const hits = words.map((w) => Math.max(...parts.map((p, i) => matchWord(w, p) * 10 + (matchWord(w, p) ? 3 - i : 0))));
    // Long words say more than "how" or "is"; of equal matches the shorter name is the closer one
    const score = hits.reduce((s, h, i) => s + h * words[i]!.length, 0) - parts[0]!.length;
    return { item, good: hits.every(Boolean) || hits.some((h) => h >= 30), score };
  });
  return scored.filter((s) => s.good).sort((a, b) => b.score - a.score).map((s) => s.item);
}
