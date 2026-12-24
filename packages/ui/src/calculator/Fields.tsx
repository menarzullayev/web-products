import { activeFields, optionsOf, D, formatMoney, formatNumber, convert, unitOf, type CalcDef, type Field, type NumberField, type Prefs, type Raw, type RowsField } from '@wp/calc';
import type { Keypad as KeypadType } from './Keypad.tsx';
import type { Rows as RowsType } from './Rows.tsx';
import type { Slider as SliderType } from './Slider.tsx';
import type { T } from './text.ts';

export interface FieldProps {
  def: CalcDef;
  raw: Raw;
  errors: Record<string, string>;
  prefs: Prefs;
  t: T;
  /** Only for calculators with an expression field, so other pages do not load it. */
  Keypad?: typeof KeypadType;
  /** The same for repeated rows. */
  Rows?: typeof RowsType;
  /** And for number fields with a slider. */
  Slider?: typeof SliderType;
  /** Keeps ids unique when two forms are on the page. */
  prefix?: string;
  onInput: (change: Raw) => void;
  onEnter: () => void;
  onUnit: (id: string, unit: string) => void;
}

function errorText(f: Field | undefined, key: string, raw: Raw, p: Prefs, t: T): string {
  const vars: Record<string, string> = { example: formatNumber(D('12.5'), p) };
  if (f?.kind === 'number') {
    const limit = key === 'max' ? f.max : key === 'above' ? f.above : f.min;
    if (limit !== undefined) {
      const unit = unitOf(f, raw, p.units);
      const v = f.unit && unit ? convert(D(limit), f.unit.metric, unit).toSignificantDigits(4) : D(limit);
      vars.limit = f.money ? formatMoney(v, p) : formatNumber(v, { ...p, decimals: 'auto' });
    }
  }
  return t(`err.${key}`, vars);
}

/** Symbols around the box: currency, % or a unit. */
function affix(f: NumberField, raw: Raw, p: Prefs): { before?: string; after?: string } {
  const unit = unitOf(f, raw, p.units);
  if (unit?.[0] === '/') return { after: `${p.currency}${unit}` };
  if (f.percentOf && raw[`${f.id}_u`] === '%') return { after: '%' };
  if (f.money) return p.currency === '$' || p.currency === 'R$' ? { before: p.currency } : { after: p.currency };
  return { after: unit ?? f.suffix };
}

export function Fields(props: FieldProps) {
  const { def, raw, t, Rows } = props;
  const list = activeFields(def, raw);
  const draw = (f: Field) =>
    f.kind === 'rows' ? Rows && <Rows key={f.id} f={f} {...props} /> : <FieldBox key={f.id} f={f} name={f.id} label={t(`field.${f.label ?? f.id}`)} {...props} />;
  const more = list.filter((f) => f.more);
  return (
    <>
      <div class="fields">{list.filter((f) => !f.more).map(draw)}</div>
      {!!more.length && (
        <details class="card more-fields" open={more.some((f) => props.errors[f.id]) || undefined}>
          <summary><h2>{t('more')}</h2></summary>
          <div class="fields">{more.map(draw)}</div>
        </details>
      )}
    </>
  );
}

export function FieldBox({ def, f, name, label, Keypad, Slider, raw, errors, prefs, t, prefix = 'f', hidden, onInput, onEnter, onUnit }: FieldProps & { f: Exclude<Field, RowsField>; name: string; label: string; hidden?: boolean }) {
  const id = `${prefix}-${name}`;
  const error = errors[name];
  const errorId = `${id}-err`;
  const hint = t(`hint.${f.id}`);
  const hasHint = !hint.startsWith('⟦');
  const common = {
    id,
    name,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [error && errorId, hasHint && `${id}-hint`].filter(Boolean).join(' ') || undefined,
  } as const;
  const value = raw[name] ?? '';
  const set = (e: { currentTarget: { value: string } }) => onInput({ [name]: e.currentTarget.value });
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onEnter();
    }
  };
  let box;
  let unit;
  if (def.swap && f.label === 'from') unit = <button type="button" class="unit swap" data-act="swap" aria-label={t('swap')} title={t('swap')} onClick={() => onInput(def.swap!(raw))}>⇄</button>;
  if (f.kind === 'expr') box = Keypad && <Keypad common={common} value={value} prefs={prefs} t={t} onInput={(v) => onInput({ [name]: v })} onEnter={onEnter} />;
  else if (f.kind === 'select')
    box = (
      <div class="field-box">
        <select class="field-input" style={t(`opt.${f.optionLabel ?? f.id}.${value}`).length > 26 ? { fontSize: 'max(16px, 1rem)' } : undefined} {...common} value={value} onChange={set}>
          {optionsOf(f, raw).map((o) => (
            <option key={o} value={o} selected={o === value}>
              {t(`opt.${f.optionLabel ?? f.id}.${o}`)}
            </option>
          ))}
        </select>
      </div>
    );
  else if (f.kind === 'list')
    box = (
      <div class="field-box">
        <textarea class="field-input" rows={3} spellcheck={false} {...common} value={value} onInput={set} />
      </div>
    );
  else if (f.kind === 'number') {
    const { before, after } = affix(f, raw, prefs);
    const feet = unitOf(f, raw, prefs.units) === 'ft+in';
    const choices = f.percentOf ? ['money', '%'] : f.choices;
    unit = choices && (
      <select class="unit" aria-label={`${label}, ${t('unit')}`} name={`${name}_u`} value={f.percentOf ? (raw[`${name}_u`] === '%' ? '%' : 'money') : unitOf(f, raw, prefs.units)} onChange={(e) => onUnit(f.id, e.currentTarget.value)}>
          {choices.map((u) => {
            const here = f.percentOf ? (raw[`${name}_u`] === '%' ? '%' : 'money') : unitOf(f, raw, prefs.units);
            return <option key={u} value={u} selected={u === here}>{u === 'money' ? prefs.currency : u[0] === '/' ? `${prefs.currency}${u}` : u === 'yr' || u === 'mo' || u === 'ft+in' ? t(`unit.${u}`) : u}</option>;
          })}
        </select>
    );
    box = (
      <div class="field-box">
        {before && !(choices && f.percentOf) && <span class="affix">{before}</span>}
        {/* Long amounts (so'm, roubles) get smaller figures; 16px is the least that iOS does not zoom into */}
        <input class="field-input" style={value.length > 5 && !f.wide ? { fontSize: 'max(16px, 1rem)' } : undefined} type="text" inputMode="decimal" autocomplete="off" {...common} value={value} onInput={set} onKeyDown={enter} />
        <span class="affix" hidden={!after || (!!choices && !feet)}>{feet ? t('feet') : after}</span>
        {feet && (
          <>
            <input class="field-input" type="text" inputMode="decimal" autocomplete="off" id={`${id}_in`} name={`${name}_in`} aria-label={`${label}, ${t('inches')}`} value={raw[`${name}_in`] ?? ''} onInput={(e) => onInput({ [`${name}_in`]: e.currentTarget.value })} onKeyDown={enter} />
            <span class="affix">{t('inches')}</span>
          </>
        )}
      </div>
    );
  } else
    box = (
      <div class="field-box">
        {f.kind === 'text' ? (
          <input class="field-input" type="text" maxLength={f.maxLength} autocomplete="off" {...common} value={value} onInput={set} onKeyDown={enter} />
        ) : (
          <input class="field-input" type={f.kind} {...(f.kind === 'date' ? { min: '0001-01-01', max: '9999-12-31' } : {})} {...common} value={value} onInput={set} onKeyDown={enter} />
        )}
      </div>
    );
  return (
    <div class={`field${f.wide || f.kind === 'list' || f.kind === 'expr' ? ' field-wide' : ''}`} data-kind={f.kind} data-invalid={error ? '' : undefined}>
      {/* The unit stands beside the label, so the number has the full width of a narrow box */}
      {unit ? <div class="field-top"><label class="field-label" for={id}>{label}</label>{unit}</div> : <label class={hidden ? 'sr-only' : 'field-label'} for={id}>{label}</label>}
      {box}
      {Slider && f.kind === 'number' && f.slider && <Slider f={f} raw={raw} prefs={prefs} onInput={onInput} />}
      {hasHint && <p class="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p class="field-error" id={errorId} role="alert">{errorText(f, error, raw, prefs, t)}</p>}
    </div>
  );
}
