import { formatVal, toIso, type Decimal, type PlainDate, type Prefs, type Raw, type Result } from '@wp/calc';
import { getSettings, track } from '../settings.ts';
import type { CalculatorProps } from './Calculator.tsx';
import type { T } from './text.ts';

/** `raw` is canonical here. Every action returns the short message shown under the result. */
export interface ActionInput extends CalculatorProps {
  raw: Raw;
  result: Result;
  shown: string;
  caption: string;
  prefs: Prefs;
  t: T;
  root: HTMLElement;
}

async function toClipboard(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    return done;
  } catch {
    return text;
  }
}
export const copy = (a: ActionInput) => toClipboard(a.shown, a.t('copied'));

export function shareUrl(a: ActionInput): string {
  const q = new URLSearchParams(Object.entries(a.raw).filter(([, v]) => v !== ''));
  const s = getSettings();
  q.set('_theme', document.documentElement.dataset.theme!);
  if (s.accent !== '0') q.set('_accent', s.accent);
  return `${location.origin}${location.pathname}#${q}`;
}
export async function share(a: ActionInput) {
  if (a.def.category === 'health' && !confirm(a.t('shareHealth'))) return '';
  const url = shareUrl(a);
  track('share', { calculator: a.def.id });
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: document.title, url });
      return '';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
  }
  return toClipboard(url, a.t('linkCopied'));
}

export async function print(a: ActionInput) {
  track('export', { calculator: a.def.id });
  window.print();
  return '';
}

export function download(name: string, blob: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** A cell that a spreadsheet could run as a formula gets an apostrophe. Real numbers are left alone. */
export function csvCell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export function toCsv(table: NonNullable<Result['table']>, t: T): string {
  const cell = (v: Decimal | number | PlainDate | string, kind: string): string => {
    if (typeof v === 'number' || typeof v === 'string') return String(v);
    if ('y' in v) return toIso(v);
    return kind === 'money' ? v.toFixed(2) : v.toDecimalPlaces(10).toFixed();
  };
  const lines = [table.cols.map((c) => t(`col.${c.key}`)), ...table.rows.map((r) => r.map((v, i) => cell(v, table.cols[i]!.kind)))];
  return `\ufeff${lines.map((l) => l.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
export async function csv(a: ActionInput) {
  if (!a.result.table) return '';
  track('export', { calculator: a.def.id });
  download(`${a.def.id}.csv`, new Blob([toCsv(a.result.table, a.t)], { type: 'text/csv;charset=utf-8' }));
  return '';
}

export async function image(a: ActionInput) {
  track('export', { calculator: a.def.id });
  await document.fonts.ready;
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rows = (a.result.more ?? []).slice(0, 8);
  const W = 1080;
  const H = 470 + rows.length * 58;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d')!;
  const text = (s: string, x: number, y: number, size: number, color: string, font: string, weight = 700, align: CanvasTextAlign = 'left', max = W - 160) => {
    c.fillStyle = v(color);
    c.textAlign = align;
    do c.font = `${weight} ${size}px ${v(font)}`;
    while (c.measureText(s).width > max && (size -= 2) > 14);
    c.fillText(s, x, y, max);
  };
  c.fillStyle = v('--bg');
  c.fillRect(0, 0, W, H);
  c.fillStyle = v('--result-bg');
  c.beginPath();
  c.roundRect(40, 120, W - 80, H - 200, 36);
  c.fill();
  text(a.name, 80, 84, 42, '--text', '--font-display');
  text(a.shown, 80, 250, 104, '--result-text', '--font-num', 800);
  text(a.caption, 80, 318, 34, '--result-text', '--font', 600);
  rows.forEach((o, i) => {
    const y = 392 + i * 58;
    text(a.t(`out.${o.key}`), 80, y, 30, '--result-muted', '--font', 500, 'left', 480);
    text(formatVal(o, a.prefs, a.t), W - 80, y, 30, '--result-text', '--font-num', 700, 'right', 420);
  });
  text(location.host, W - 40, H - 32, 26, '--muted', '--font', 600, 'right');
  // The mark of the site before its address: the drawing of icon.svg, scaled to the text
  c.translate(W - 40 - c.measureText(location.host).width - 52, H - 64);
  c.scale(0.1, 0.1);
  c.fill(new Path2D('M168 250a88 88 0 0 1 176 0zM113 298h286a21 21 0 0 1 0 42h-286a21 21 0 0 1 0-42zM113 384h286a21 21 0 0 1 0 42h-286a21 21 0 0 1 0-42z'));
  c.strokeStyle = c.fillStyle;
  c.lineWidth = 36;
  c.lineCap = 'round';
  c.stroke(new Path2D('M130 250H92M167 161L140 134M256 124V86M345 161L372 134M382 250H420'));
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('no image');
  download(`${a.def.id}.png`, blob);
  return '';
}

interface PictureInPicture { requestWindow(o: { width: number; height: number }): Promise<Window> }
/** Moves the calculator into an always-on-top window and brings it back when that window closes. */
export async function float(a: ActionInput) {
  const pip = (window as unknown as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;
  if (!pip) return '';
  const win = await pip.requestWindow({ width: 380, height: 560 });
  const place = document.createComment('calculator');
  a.root.before(place);
  for (const node of document.head.querySelectorAll('link[rel=stylesheet], style')) win.document.head.append(node.cloneNode(true));
  const copyLook = () => {
    for (const { name, value } of document.documentElement.attributes) win.document.documentElement.setAttribute(name, value);
  };
  copyLook();
  const watch = new MutationObserver(copyLook);
  watch.observe(document.documentElement, { attributes: true });
  win.document.title = a.name;
  win.document.body.className = 'float-host';
  win.document.body.append(a.root);
  win.addEventListener('pagehide', () => {
    watch.disconnect();
    place.replaceWith(a.root);
  });
  return '';
}
