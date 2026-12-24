import { Decimal } from './decimal.ts';

/** point: 1,234.5 · space: 1 234,5 · comma: 1.234,5 */
export type NumberFormat = 'point' | 'space' | 'comma';

const PREFIX = /^(?:[$€₽£¥]|R\$|US\$|USD|EUR|RUB|BRL|UZS|so['ʻʼ’‘]m)\s*/i;
// One unit word (kg, km/h, m², so'm, %) after the number. It never contains a digit.
const SUFFIX = /\s*(?:[$€₽£¥%°]|R\$|[\p{L}'ʻʼ’‘/²³.]{1,14})$/u;

const grouped = (s: string, sep: string) =>
  new RegExp(`^\\d{1,3}(?:\\${sep}\\d{3})+$`).test(s) || new RegExp(`^\\d{1,2}(?:\\${sep}\\d{2})*\\${sep}\\d{3}$`).test(s);

/**
 * Reads what a person typed or pasted: "$1,250.00", "75 kg", "1 234,5".
 * An ambiguous value such as "1,234" follows the active format. Returns null when it is not one number.
 */
export function parseNumber(text: string, format: NumberFormat = 'point'): Decimal | null {
  let s = text
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/[\u2212\u2013]/g, '-')
    .trim();
  let sign = '';
  const takeSign = () => {
    const m = /^([+-])\s*/.exec(s);
    if (m && !sign) {
      sign = m[1]!;
      s = s.slice(m[0].length);
    }
  };
  takeSign();
  s = s.replace(PREFIX, '');
  takeSign();
  const sci = /^(\d+(?:[.,]\d+)?|[.,]\d+)e([+-]?\d{1,4})$/i.exec(s);
  if (sci) return new Decimal(`${sign}${sci[1]!.replace(',', '.')}e${sci[2]}`);
  // "1.5kg" and "12." keep their digits: the suffix must start with something other than a separator
  if (/\d.*[^\d.,\s]/.test(s)) s = s.replace(SUFFIX, '');
  s = s.trim();
  if (!/^[\d.,'’ ]+$/.test(s) || !/\d/.test(s)) return null;

  if (/['’ ]/.test(s)) {
    const [, whole = '', rest = ''] = /^([\d'’ ]+)(.*)$/.exec(s) ?? [];
    if (!/^\d{1,3}(?:['’ ]\d{3})+$/.test(whole)) return null;
    s = whole.replace(/\D/g, '') + rest;
    if ((s.match(/[.,]/g) ?? []).length > 1) return null;
    return finish(sign, s.replace(',', '.'));
  }
  const commas = s.split(',').length - 1;
  const points = s.split('.').length - 1;
  if (commas && points) {
    const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const grp = dec === ',' ? '.' : ',';
    const [whole = '', frac = '', extra] = s.split(dec);
    if (extra !== undefined || !grouped(whole, grp)) return null;
    return finish(sign, `${whole.split(grp).join('')}.${frac}`);
  }
  if (commas + points === 0) return finish(sign, s);
  const sep = commas ? ',' : '.';
  if (commas + points > 1) return grouped(s, sep) ? finish(sign, s.split(sep).join('')) : null;
  const groupChar = format === 'point' ? ',' : format === 'comma' ? '.' : ' ';
  if (sep === groupChar && /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return finish(sign, s.replace(sep, ''));
  return finish(sign, s.replace(',', '.'));
}

function finish(sign: string, s: string): Decimal | null {
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null;
  return new Decimal(sign + (s.startsWith('.') ? `0${s}` : s.replace(/\.$/, '')));
}

/** A list such as "4, 8; 15" or one number per line. A comma without a space can be a decimal comma. */
export function parseList(text: string, format: NumberFormat = 'point'): Decimal[] | null {
  const out: Decimal[] = [];
  for (const part of text.split(/[;\s]+|,(?=\s|$)/).filter(Boolean)) {
    const one = parseNumber(part, format);
    if (one) {
      out.push(one);
      continue;
    }
    const many = part.split(',').filter(Boolean).map((p) => parseNumber(p, format));
    if (many.length < 2 || many.some((m) => !m)) return null;
    out.push(...(many as Decimal[]));
  }
  return out;
}

/** Text for an input box: active decimal mark, no grouping. */
export function toInputText(v: Decimal, format: NumberFormat): string {
  const s = v.toFixed();
  return format === 'point' ? s : s.replace('.', ',');
}
