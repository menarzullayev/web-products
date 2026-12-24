/** Calendar dates only: no time zone, no daylight saving. */
export interface PlainDate { y: number; m: number; d: number }

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y: number, m: number) => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

export function parseDate(iso: string): PlainDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const date = { y: +m[1]!, m: +m[2]!, d: +m[3]! };
  if (date.y < 1 || date.m < 1 || date.m > 12 || date.d < 1 || date.d > daysInMonth(date.y, date.m)) return null;
  return date;
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const toIso = (d: PlainDate) => `${pad(d.y, 4)}-${pad(d.m)}-${pad(d.d)}`;

/** Day number, 1970-01-01 = 0 (proleptic Gregorian). */
export function toDays({ y, m, d }: PlainDate): number {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return Math.round(t.getTime() / 864e5);
}
export function fromDays(n: number): PlainDate {
  const t = new Date(n * 864e5);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const addDays = (d: PlainDate, n: number) => fromDays(toDays(d) + n);
export const compareDates = (a: PlainDate, b: PlainDate) => toDays(a) - toDays(b);
/** 0 = Sunday */
export const weekday = (d: PlainDate) => (((toDays(d) + 4) % 7) + 7) % 7;

/** Adds months; a day that does not exist becomes the last day of that month. */
export function addMonths(date: PlainDate, n: number): PlainDate {
  const total = date.y * 12 + date.m - 1 + n;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return { y, m, d: Math.min(date.d, daysInMonth(y, m)) };
}
/** The visitor's own calendar date. */
export function today(now = new Date()): PlainDate {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}
