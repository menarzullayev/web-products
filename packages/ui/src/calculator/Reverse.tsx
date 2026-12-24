import { useMemo, useState } from 'preact/hooks';
import { activeFields, convert, fieldVal, formatVal, parseNumber, solveFor, toInputText, unitOf, type NumberField, type Val } from '@wp/calc';
import type { ExtraProps } from './Calculator.tsx';

/** Type the result you want, choose what may change, and see the value that gives it. Nothing is replaced without a click. */
export function Reverse({ def, raw, input, result, prefs, t, labels, onInput }: ExtraProps) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState('');
  const fields = activeFields(def, raw).filter((f): f is NumberField => f.kind === 'number' && def.solve!(raw.mode ?? '').includes(f.id));
  const f = fields.find((x) => x.id === picked) ?? fields[0];
  const main = result.main;
  const kind = main.kind;
  const typed = parseNumber(text, prefs.format);
  const unit = kind === 'quantity' && typeof main.unit !== 'string' ? main.unit : undefined;
  const target = typed && unit ? convert(typed, unit[prefs.units], unit.metric) : typed;
  const found = useMemo(() => (f && target ? solveFor(def, input, f.id, target, prefs.units) : null), [text, f?.id, raw, prefs]);
  if (!f) return null;
  const name = t(`field.${f.label ?? f.id}`);
  const label = labels[`out.${main.key}`] ?? t('result');
  const own = unitOf(f, raw, prefs.units);
  const asPercent = f.percentOf && raw[`${f.id}_u`] === '%';
  const apply = () => {
    if (!found) return;
    let v = f.unit && own ? convert(found.value, f.unit.metric, own) : found.value;
    if (asPercent) v = v.times(100).div(input[f.percentOf!]);
    if (own === 'ft+in') return onInput({ [f.id]: v.div(12).floor().toFixed(), [`${f.id}_in`]: toInputText(v.mod(12).toDecimalPlaces(2), prefs.format) });
    onInput({ [f.id]: toInputText(v.toSignificantDigits(12), prefs.format) });
  };
  const suffix = kind === 'money' ? prefs.currency : kind === 'percent' ? '%' : unit ? unit[prefs.units] : '';
  return (
    <details class="card reverse no-print">
      <summary><h2>{t('reverse')}</h2></summary>
      <p class="field-hint">{t('reverseHint')}</p>
      <div class="fields">
        <div class="field field-wide" data-kind="number">
          <label class="field-label" for="reverse-target">{t('reverseWant', { result: label })}</label>
          <div class="field-box">
            <input id="reverse-target" class="field-input" type="text" inputMode="decimal" autocomplete="off" value={text} onInput={(e) => setText(e.currentTarget.value)} />
            {suffix && <span class="affix">{suffix}</span>}
          </div>
        </div>
        <div class="field field-wide" data-kind="select">
          <label class="field-label" for="reverse-field">{t('reverseFind')}</label>
          <div class="field-box">
            <select id="reverse-field" class="field-input" value={f.id} onChange={(e) => setPicked(e.currentTarget.value)}>
              {fields.map((x) => <option key={x.id} value={x.id} selected={x.id === f.id}>{t(`field.${x.label ?? x.id}`)}</option>)}
            </select>
          </div>
        </div>
      </div>
      <div role="status" class="reverse-out">
        {text.trim() && !typed && <p class="field-error">{t('err.number', { example: '12' })}</p>}
        {target && !found && <p class="field-error">{t('reverseNone', { field: name })}</p>}
        {found && (
          <>
            <p><strong>{name}: {fieldVal(f, found.value, prefs, t, raw)}</strong></p>
            {!found.exact && <p class="field-hint">{t('reverseNear', { value: formatVal({ ...main, v: found.achieved } as Val, prefs, t) })}</p>}
            <button type="button" class="btn" data-act="reverse-apply" onClick={apply}>{t('reverseApply', { field: name })}</button>
          </>
        )}
      </div>
    </details>
  );
}
