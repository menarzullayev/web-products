import { D, Decimal } from './decimal.ts';
import { toDays } from './date.ts';
import type { NumberFormat } from './number.ts';
import type { Field, NumberField, Outcome, Raw, Val } from './index.ts';
import { unitOf } from './run.ts';
import { convert, type UnitId, type UnitSystem } from './units.ts';

export interface Prefs {
  lang: string;
  format: NumberFormat;
  decimals: 'auto' | '0' | '2' | '4' | '6';
  currency: string;
  units: UnitSystem;
}
const LOCALE: Record<NumberFormat, string> = { point: 'en-US', space: 'ru-RU', comma: 'de-DE' };
const cache = new Map<string, Intl.NumberFormat>();
function intl(format: NumberFormat, min: number, max: number) {
  const key = `${format}${min},${max}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.NumberFormat(LOCALE[format], { minimumFractionDigits: min, maximumFractionDigits: max })));
  return f;
}
const mark = (s: string, format: NumberFormat) => (format === 'point' ? s : s.replace('.', ','));
const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

export function formatNumber(v: Decimal, p: Prefs, opts: { money?: boolean; signed?: boolean; exact?: boolean; digits?: number } = {}): string {
  const abs = v.abs();
  const sign = v.isNegative() && !v.isZero() ? '−' : opts.signed && abs.gt(0) ? '+' : '';
  if (abs.gte('1e15') || (abs.gt(0) && abs.lt('1e-6') && !opts.money)) {
    const [m = '', e = '0'] = abs.toSignificantDigits(8).toExponential().split('e');
    return `${sign}${mark(m, p.format)} × 10${[...e.replace('+', '')].map((c) => SUP[c]).join('')}`;
  }
  let min = 0;
  let r: Decimal;
  if (opts.exact) r = abs;
  else if (p.decimals !== 'auto') r = abs.toDecimalPlaces((min = Number(p.decimals)));
  else if (opts.money) r = abs.toDecimalPlaces((min = 2));
  else r = abs.toDecimalPlaces(opts.digits ?? Math.max(0, Math.min(10, 9 - Math.max(abs.e, 0))));
  const text = r.toFixed();
  // Intl groups the whole part; the exact fraction is added as text so no digit is lost in a double
  const [whole = '0', frac = ''] = text.split('.');
  const body = intl(p.format, 0, 0).format(BigInt(whole)) + (frac || min ? (p.format === 'point' ? '.' : ',') + frac.padEnd(min, '0') : '');
  return (r.isZero() ? '' : sign) + body;
}

export function formatMoney(v: Decimal, p: Prefs, signed = false): string {
  const n = formatNumber(v.abs(), p, { money: true });
  const sign = v.isNegative() && !v.isZero() ? '−' : signed && v.gt(0) ? '+' : '';
  if (p.currency === '$') return `${sign}$${n}`;
  if (p.currency === 'R$') return `${sign}R$\u00a0${n}`;
  return `${sign}${n}\u00a0${p.currency}`;
}
/** Units that belong to money ("per litre") carry the currency. */
export function formatQuantity(v: Decimal, unit: UnitId, p: Prefs, digits?: number): string {
  if (unit[0] === '/') return `${formatMoney(v, p)}${unit}`;
  if (unit === 'ft+in') {
    const total = v.toDecimalPlaces(1);
    return `${total.div(12).floor()}\u00a0ft ${formatNumber(total.mod(12), p)}\u00a0in`;
  }
  return `${formatNumber(v, p, { digits })}\u00a0${unit}`;
}

export function formatVal(val: Val, p: Prefs, text: (key: string) => string): string {
  switch (val.kind) {
    case 'money': return formatMoney(val.v, p, val.signed);
    case 'percent': return `${formatNumber(val.v, p, val)}%`;
    case 'integer': return formatNumber(val.v, { ...p, decimals: 'auto' }, val);
    case 'number': return formatNumber(val.v, p, val);
    case 'quantity': {
      if (typeof val.unit === 'string') return formatQuantity(val.v, val.unit, p, val.digits);
      const unit = val.unit[p.units];
      return formatQuantity(convert(val.v, val.unit.metric, unit), unit, p, val.digits);
    }
    case 'date':
      return new Intl.DateTimeFormat(p.lang, {
        timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', ...(val.weekday ? { weekday: 'long' } : {}),
      }).format(toDays(val.v) * 864e5);
    case 'span': {
      const parts = Object.entries(val.v).map(([unit, n]) => {
        // Intl supplies the plural word; the number itself follows the visitor's format
        const count = new Decimal(n);
        return new Intl.NumberFormat(p.lang, { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: 10 })
          .formatToParts(count.toNumber())
          .map((x) => (x.type === 'unit' || x.type === 'literal' ? x.value : ''))
          .join('')
          .replace(/^\s*/, `${formatNumber(count, p.decimals === 'auto' || count.isInteger() ? { ...p, decimals: 'auto' } : p)}\u00a0`);
      });
      return parts.join(', ');
    }
    case 'list': return val.v.map((v) => formatNumber(v, p)).join('; ');
    case 'text': return text(`txt.${val.v}`);
    case 'raw': return val.v;
  }
}

/** Every digit of a value that is shown shortened, or null when nothing is hidden. */
export function fullText(val: Val, p: Prefs, text: (key: string) => string): string | null {
  if (!Decimal.isDecimal(val.v) || val.kind === 'integer') return null;
  let v = val.v as Decimal;
  let after = val.kind === 'percent' ? '%' : '';
  if (val.kind === 'quantity') {
    const unit = typeof val.unit === 'string' ? val.unit : val.unit[p.units];
    if (unit === 'ft+in' || unit[0] === '/') return null;
    v = typeof val.unit === 'string' ? v : convert(v, val.unit.metric, unit);
    after = `\u00a0${unit}`;
  }
  // The last places of a 40-digit calculation can hold rounding noise
  v = v.toSignificantDigits(v.isInteger() ? 32 : 28);
  if (v.abs().gte('1e40') || (v.abs().lt('1e-30') && !v.isZero())) return null;
  const [whole = '0', frac] = v.abs().toFixed().split('.');
  const digits = intl(p.format, 0, 0).format(BigInt(whole)) + (frac ? (p.format === 'point' ? '.' : ',') + frac : '');
  const full = `${v.isNegative() && !v.isZero() ? '−' : ''}${digits}${after}`;
  const shown = formatVal({ ...val, signed: false } as Val, p, text);
  if (val.kind === 'money') return v.decimalPlaces() > 2 ? full : null;
  return v.eq(0) || shown === full || (p.decimals !== 'auto' && v.decimalPlaces() <= Number(p.decimals)) ? null : full;
}

/** How an input is shown inside sentences and steps: exactly as typed, with its symbol. */
export function inputVal(f: Field, v: unknown, p: Prefs, text: (key: string) => string, raw: Raw = {}): string {
  if (v === undefined || v === null) return '';
  if (f.kind === 'number') {
    const n = v as Decimal;
    if (f.money && !f.unit) return formatMoney(n, p);
    // A period is shown as a plain number of years: the sentence names the unit
    if (f.unit?.metric === 'yr') return formatNumber(n.toDecimalPlaces(4), p, { exact: true });
    if (f.unit) {
      const unit = unitOf(f, raw, p.units)!;
      return formatQuantity(convert(n, f.unit.metric, unit).toSignificantDigits(12), unit, p);
    }
    return formatNumber(n, p, { exact: true }) + (f.suffix === '%' ? '%' : f.suffix ? `\u00a0${f.suffix}` : '');
  }
  if (f.kind === 'date') return formatVal({ kind: 'date', v: v as never }, p, text);
  if (f.kind === 'select') return text(`opt.${f.optionLabel ?? f.id}.${v as string}`);
  if (f.kind === 'list') return (v as Decimal[]).map((n) => formatNumber(n, p, { exact: true })).join('; ');
  return typeof v === 'string' ? v : '';
}

/** The same with its label standing alone, so a period names its units: "30 years 1 month". */
export function fieldVal(f: NumberField, v: Decimal, p: Prefs, text: (key: string) => string, raw: Raw = {}): string {
  if (f.unit?.metric !== 'yr') return inputVal(f, v, p, text, raw);
  const months = v.times(12).toDecimalPlaces(6);
  const [year, month] = [months.div(12).floor(), months.mod(12)];
  return formatVal({ kind: 'span', v: { ...(year.isZero() ? {} : { year }), ...(month.isZero() ? {} : { month }) } }, p, text);
}

export const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{([\w.]+)\}/g, (all, name: string) => vars[name] ?? all);

/** Every {name} available to captions, steps and the worked example. */
export function templateVars(fields: readonly Field[], raw: Raw, out: Extract<Outcome, { ok: true }>, p: Prefs, text: (key: string) => string) {
  const vars: Record<string, string> = {};
  // {pct} is "15%", {pct.n} is "15": the plain number, for use inside a formula
  const plain = (id: string, v: unknown, exact: boolean) => {
    if (Decimal.isDecimal(v)) vars[`${id}.n`] = formatNumber(v, exact ? p : { ...p, decimals: 'auto' }, { exact });
  };
  for (const f of fields) {
    if (f.kind === 'rows') continue;
    vars[f.label ?? f.id] = inputVal(f, out.input[f.id], p, text, raw);
    if (f.kind === 'number' && !f.unit) plain(f.id, out.input[f.id], true);
  }
  for (const o of [out.result.main, ...(out.result.more ?? [])]) {
    vars[o.key] = formatVal(o, p, text);
    if (o.kind !== 'quantity') plain(o.key, o.v, false);
  }
  if (raw.mode) vars.mode = text(`mode.${raw.mode}`);
  return vars;
}

/** Numbers written in page text: [[1234.5]] is formatted, [[$20000]] is money scaled for the language. */
export const fillNumbers = (s: string, p: Prefs, moneyScale: number) =>
  s.replace(/\[\[(\$?)(-?[\d.]+)\]\]/g, (_, money: string, n: string) => {
    if (!money) return formatNumber(D(n), p, { exact: true });
    const v = D(n).times(moneyScale);
    return v.isInteger() ? formatMoney(v, { ...p, decimals: '0' }) : formatMoney(v, p);
  });
