import { Decimal } from './decimal.ts';
import { parseDate } from './date.ts';
import { parseList, parseNumber, toInputText, type NumberFormat } from './number.ts';
import { CalcError, type CalcDef, type Field, type NumberField, type Result, type RowsField } from './types.ts';
import { convert, isReciprocal, type UnitId, type UnitSystem } from './units.ts';

/** Text in every input box, keyed by field id. `mode` holds the active mode. */
export type Raw = Record<string, string>;
export interface RunOptions { format: NumberFormat; units: UnitSystem }
export type Outcome =
  | { ok: true; result: Result; input: Record<string, any> }
  | { ok: false; errors: Record<string, string>; message?: string; empty: boolean };

export const activeFields = (def: CalcDef, raw: Raw): Field[] =>
  def.fields.filter((f) => (!f.modes || f.modes.includes(raw.mode ?? '')) && (!f.when || f.when(raw)));

export const optionsOf = (f: Extract<Field, { kind: 'select' }>, raw: Raw) =>
  typeof f.options === 'function' ? f.options(raw) : f.options;

export function rowCount(f: RowsField, raw: Raw): number {
  const n = Number(raw[`${f.id}.n`]);
  return Number.isInteger(n) ? Math.min(Math.max(n, f.minRows), f.maxRows) : f.rows.length;
}

/** First inputs of a page. `moneyScale` makes amounts realistic for the currency (1 dollar is not 1 so'm). */
export function defaultRaw(def: CalcDef, opts: RunOptions & { moneyScale?: number; todayIso: string }): Raw {
  const raw: Raw = {};
  if (def.modes) raw.mode = def.modes[0]!;
  const num = (f: NumberField, text: string) => {
    if (text === '') return '';
    let v = new Decimal(text);
    if (f.money) v = v.times(opts.moneyScale ?? 1);
    if (f.unit && opts.units === 'imperial') {
      // An example reads better as 154 lb than as 154.324 lb
      v = convert(v, f.unit.metric, f.unit.imperial);
      v = f.unit.imperial === 'ft+in' ? v.toDecimalPlaces(0) : v.toSignificantDigits(3);
    }
    return toInputText(v, opts.format);
  };
  for (const f of def.fields) {
    if (f.kind === 'rows') {
      raw[`${f.id}.n`] = String(f.rows.length);
      f.rows.forEach((row, i) =>
        f.columns.forEach((c) => {
          const text = row[c.id] ?? c.default;
          raw[`${f.id}.${i}.${c.id}`] = c.kind === 'number' ? num(c, text) : text;
        }),
      );
    } else if (f.kind === 'number') {
      raw[f.id] = num(f, f.default);
      if (f.unit?.[opts.units] === 'ft+in') splitFeet(f, raw, opts.format);
    } else if (f.kind === 'date' && f.default === 'today') raw[f.id] = opts.todayIso;
    else if (f.kind === 'list')
      raw[f.id] = f.default.split(/[;\s]+/).map((t) => toInputText(new Decimal(t), opts.format)).join('; ');
    else raw[f.id] = f.kind === 'expr' && opts.format !== 'point' ? f.default.replace('.', ',') : f.default;
  }
  return raw;
}

const sig = (v: Decimal) => v.toSignificantDigits(6);
/** The unit a field is typed in: the visitor's own choice, or the one of the active system. */
export function unitOf(f: NumberField, raw: Raw, units: UnitSystem): UnitId | undefined {
  const own = raw[`${f.id}_u`] as UnitId;
  return f.choices?.includes(own) ? own : f.unit?.[units];
}
/** Height is typed as feet plus inches: the inches live in `<id>_in`. */
function splitFeet(f: NumberField, raw: Raw, format: NumberFormat) {
  const total = parseNumber(raw[f.id] ?? '', format);
  if (!total) return;
  raw[f.id] = total.div(12).floor().toFixed();
  raw[`${f.id}_in`] = toInputText(total.mod(12).toDecimalPlaces(2), format);
}

/** What was typed before a unit switch. Switching straight back restores it, so rounding never drifts. */
const beforeSwitch = new WeakMap<Raw, { raw: Raw; units: UnitSystem }>();
const sameUnits = (def: CalcDef, a: Raw, au: UnitSystem, b: Raw, bu: UnitSystem) =>
  def.fields.every((f) => f.kind !== 'number' || (unitOf(f, a, au) === unitOf(f, b, bu) && (a[`${f.id}_u`] === '%') === (b[`${f.id}_u`] === '%')));

function convertField(f: NumberField, raw: Raw, next: Raw, opts: RunOptions, from: UnitId, to: UnitId) {
  const v = readUnitNumber(f, raw, opts);
  delete next[`${f.id}_in`];
  if (!v || (isReciprocal(from) && v.lte(0))) return;
  next[f.id] = toInputText(sig(convert(v, from, to)), opts.format);
  if (to === 'ft+in') splitFeet(f, next, opts.format);
}
function restoreOr(def: CalcDef, raw: Raw, next: Raw, opts: RunOptions, units: UnitSystem): Raw {
  const before = beforeSwitch.get(raw);
  if (before && sameUnits(def, before.raw, before.units, next, units)) return before.raw;
  beforeSwitch.set(next, { raw, units: opts.units });
  return next;
}

/** Converts what is already typed when the visitor switches between metric and imperial. */
export function switchUnits(def: CalcDef, raw: Raw, opts: RunOptions, to: UnitSystem): Raw {
  if (opts.units === to) return raw;
  const next = { ...raw };
  for (const f of def.fields) {
    if (f.kind !== 'number' || !f.unit || f.unit.metric === f.unit.imperial) continue;
    const from = unitOf(f, raw, opts.units)!;
    delete next[`${f.id}_u`];
    if (from !== f.unit[to]) convertField(f, raw, next, opts, from, f.unit[to]);
  }
  return restoreOr(def, raw, next, opts, to);
}
/** Changes the unit of one field and converts what is typed in it. `%` is for fields with `percentOf`. */
export function changeUnit(def: CalcDef, raw: Raw, opts: RunOptions, id: string, to: string): Raw {
  const f = def.fields.find((x) => x.id === id) as NumberField;
  const next = { ...raw, [`${id}_u`]: to };
  if (f.percentOf) {
    if ((raw[`${id}_u`] === '%') === (to === '%')) return raw;
    const base = parseNumber(raw[f.percentOf] ?? '', opts.format);
    const v = parseNumber(raw[id] ?? '', opts.format);
    if (v && base?.gt(0)) next[id] = toInputText(to === '%' ? sig(v.times(100).div(base)) : v.times(base).div(100).toDecimalPlaces(2), opts.format);
  } else {
    const from = unitOf(f, raw, opts.units)!;
    if (from === to) return raw;
    convertField(f, raw, next, opts, from, to as UnitId);
  }
  return restoreOr(def, raw, next, opts, opts.units);
}
function readUnitNumber(f: NumberField, raw: Raw, opts: RunOptions): Decimal | null {
  const text = raw[f.id] ?? '';
  if (unitOf(f, raw, opts.units) === 'ft+in') {
    const inches = raw[`${f.id}_in`] ?? '';
    const ft = text.trim() ? parseNumber(text, opts.format) : new Decimal(0);
    const inch = inches.trim() ? parseNumber(inches, opts.format) : new Decimal(0);
    return ft && inch && !inch.isNegative() ? ft.times(12).plus(inch) : null;
  }
  return parseNumber(text, opts.format);
}

/** Example amounts follow the currency until the visitor types: only untouched money fields change. */
export function rescaleExamples(def: CalcDef, raw: Raw, was: Raw, now: Raw, touched: ReadonlySet<string>): Raw {
  const next = { ...raw };
  for (const f of def.fields) if (f.kind === 'number' && f.money && !touched.has(f.id) && raw[f.id] === was[f.id] && raw[`${f.id}_u`] !== '%') next[f.id] = now[f.id]!;
  return next;
}

const SEP = /[.,]/g;
/** Rewrites typed numbers when the number format changes, and to the canonical form used for storage and links. */
export function reformat(def: CalcDef, raw: Raw, from: NumberFormat, to: NumberFormat): Raw {
  if (from === to) return raw;
  const next = { ...raw };
  const conv = (key: string) => {
    const v = parseNumber(raw[key] ?? '', from);
    if (v) next[key] = toInputText(v, to);
  };
  for (const f of def.fields) {
    if (f.kind === 'number') [f.id, `${f.id}_in`].filter((k) => k in raw).forEach(conv);
    else if (f.kind === 'list') {
      const list = f.id in raw && parseList(raw[f.id]!, from);
      if (list) next[f.id] = list.map((v) => toInputText(v, to)).join('; ');
    } else if (f.kind === 'expr') {
      if (f.id in raw) next[f.id] = raw[f.id]!.replace(SEP, to === 'point' ? '.' : ',');
    } else if (f.kind === 'rows')
      for (let i = 0; i < rowCount(f, raw); i++)
        f.columns.forEach((c) => c.kind === 'number' && conv(`${f.id}.${i}.${c.id}`));
  }
  return next;
}

/** Parses, validates and computes. Never throws for anything a visitor can type. */
export function run(def: CalcDef, raw: Raw, opts: RunOptions): Outcome {
  const errors: Record<string, string> = {};
  const input: Record<string, any> = { mode: raw.mode };
  let empty = false;

  const number = (f: NumberField, key: string, text: string, v: Decimal | null) => {
    if (!text.trim()) {
      if (!f.optional) empty = true;
      return undefined;
    }
    if (!v) errors[key] = 'number';
    else if (!v.isFinite() || v.abs().gt('1e100')) errors[key] = 'overflow';
    else {
      // Limits are written in the metric unit; a reciprocal unit cannot be zero
      const unit = unitOf(f, raw, opts.units);
      if (isReciprocal(unit) && v.lte(0)) return void (errors[key] = 'positive');
      if (unit && f.unit) v = convert(v, unit, f.unit.metric);
      if (f.percentOf && raw[`${f.id}_u`] === '%') {
        if (v.lt(0)) return void (errors[key] = 'negative');
        // The base field comes first in the list, so it is already read
        return (input[f.percentOf] as Decimal | undefined)?.times(v).div(100);
      }
      if (f.integer && !v.isInteger()) errors[key] = 'integer';
      else if (f.above !== undefined && v.lte(f.above)) errors[key] = f.above === '0' ? 'positive' : 'above';
      else if (f.min !== undefined && v.lt(f.min)) errors[key] = f.min === '0' ? 'negative' : 'min';
      else if (f.max !== undefined && v.gt(f.max)) errors[key] = 'max';
      else return v;
    }
    return undefined;
  };

  for (const f of activeFields(def, raw)) {
    const text = raw[f.id] ?? '';
    if (f.kind === 'number') {
      const both = unitOf(f, raw, opts.units) === 'ft+in' ? text + (raw[`${f.id}_in`] ?? '') : text;
      input[f.id] = number(f, f.id, both, readUnitNumber(f, raw, opts));
    } else if (f.kind === 'select') {
      if (optionsOf(f, raw).includes(text)) input[f.id] = text;
      else input[f.id] = optionsOf(f, raw)[0];
    } else if (f.kind === 'date') {
      if (!text) {
        if (!f.optional) empty = true;
      } else if (!(input[f.id] = parseDate(text))) errors[f.id] = 'date';
    } else if (f.kind === 'time') {
      if (!text) empty = true;
      else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) input[f.id] = text;
      else errors[f.id] = 'time';
    } else if (f.kind === 'list') {
      const list = parseList(text, opts.format);
      if (!text.trim()) empty = true;
      else if (!list) errors[f.id] = 'list';
      else if (list.length < (f.minItems ?? 1)) errors[f.id] = 'fewItems';
      else if (list.length > (f.maxItems ?? 1000)) errors[f.id] = 'manyItems';
      else if (list.some((v) => v.abs().gt('1e100'))) errors[f.id] = 'overflow';
      else input[f.id] = list;
    } else if (f.kind === 'rows') {
      const rows: Record<string, unknown>[] = [];
      for (let i = 0; i < rowCount(f, raw); i++) {
        const cell = (id: string) => raw[`${f.id}.${i}.${id}`] ?? '';
        // A row with no number typed is skipped, not an error
        if (f.columns.every((c) => c.kind !== 'number' || !cell(c.id).trim())) continue;
        const row: Record<string, unknown> = {};
        for (const c of f.columns) {
          const key = `${f.id}.${i}.${c.id}`;
          if (c.kind === 'number') row[c.id] = number(c, key, cell(c.id), parseNumber(cell(c.id), opts.format));
          else if (c.kind === 'select') row[c.id] = optionsOf(c, raw).includes(cell(c.id)) ? cell(c.id) : c.default;
          else row[c.id] = cell(c.id).slice(0, c.maxLength);
        }
        rows.push(row);
      }
      if (!rows.length) empty = true;
      input[f.id] = rows;
    } else {
      if (!text.trim() && !f.optional) empty = true;
      input[f.id] = f.kind === 'expr' ? text.replace(/,/g, '.') : text;
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors, empty: false };
  if (empty) return { ok: false, errors: {}, empty: true };
  const crossErrors = def.validate?.(input);
  if (crossErrors && Object.keys(crossErrors).length) return { ok: false, errors: crossErrors, empty: false };
  try {
    const result = def.compute(input, { units: opts.units });
    for (const o of [result.main, ...(result.more ?? [])])
      if (Decimal.isDecimal(o.v) && !(o.v as Decimal).isFinite()) throw new CalcError('overflow');
    return { ok: true, result, input };
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    return { ok: false, errors: e.field ? { [e.field]: e.key } : {}, message: e.field ? undefined : e.key, empty: false };
  }
}
