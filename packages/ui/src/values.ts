import { rowCount, type CalcDef, type Field, type Raw } from '@wp/calc';
import { storage } from './settings.ts';

export const MAX_VALUE = 200;
export const MAX_TEXT = 2000;

/** Values from links, files and storage are untrusted: short strings under safe keys only. */
export function cleanValues(value: unknown): Raw {
  const out: Raw = {};
  if (!value || typeof value !== 'object') return out;
  for (const [k, v] of Object.entries(value).slice(0, 400)) if (/^_?[A-Za-z][\w.]{0,40}$/.test(k) && typeof v === 'string' && v.length <= MAX_TEXT) out[k] = v;
  return out;
}
/** Keeps only the values this calculator really has. */
export function valuesFor(def: CalcDef, value: unknown): Raw {
  const all = cleanValues(value);
  const out: Raw = {};
  const take = (key: string, f?: Field) => {
    const v = all[key];
    if (v !== undefined && v.length <= (f?.kind === 'list' || f?.kind === 'expr' ? MAX_TEXT : MAX_VALUE)) out[key] = v;
  };
  if (def.modes?.includes(all.mode ?? '')) take('mode');
  for (const f of def.fields) {
    if (f.kind === 'rows') {
      take(`${f.id}.n`);
      for (let i = 0; i < rowCount(f, all); i++) f.columns.forEach((c) => take(`${f.id}.${i}.${c.id}`));
    } else {
      take(f.id, f);
      if (f.kind === 'number' && (f.unit?.imperial === 'ft+in' || f.choices?.includes('ft+in'))) take(`${f.id}_in`);
      if (f.kind === 'number' && (f.choices || f.percentOf)) take(`${f.id}_u`);
    }
  }
  if (all._units === 'metric' || all._units === 'imperial') out._units = all._units;
  return out;
}


export const lastValues = (calc: string): Raw => cleanValues((storage.get('wp.last') as Record<string, unknown> | null)?.[calc]);
export function keepLast(calc: string, values: Raw) {
  const all = storage.get('wp.last');
  storage.set('wp.last', { ...(all && typeof all === 'object' ? all : {}), [calc]: values });
}
