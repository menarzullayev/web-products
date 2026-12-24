import { convert, D, parseNumber, unitOf, type NumberField, type Prefs, type Raw } from '@wp/calc';
import { feedback, scaleOf } from '../settings.ts';

/** The slider's ends in the unit and currency that the field shows now. */
export function sliderRange(f: NumberField, raw: Raw, p: Prefs): readonly [from: number, to: number, step: number] {
  if (raw[`${f.id}_u`] === '%') return [0, 100, 1];
  const [from, to, step] = f.slider!;
  const scale = f.money ? scaleOf(p.currency) : 1;
  const unit = unitOf(f, raw, p.units);
  if (!f.unit || !unit || unit === f.unit.metric) return [from * scale, to * scale, step * scale];
  const at = (v: number) => convert(D(v), f.unit!.metric, unit).toNumber();
  // Months one by one, inches one by one; elsewhere the nearest round step below
  const size = 10 ** Math.floor(Math.log10(at(step)));
  const even = unit === 'mo' || unit === 'ft+in' ? 1 : size * (at(step) / size >= 5 ? 5 : at(step) / size >= 2 ? 2 : 1);
  return [Math.ceil(at(from) / even) * even, Math.floor(at(to) / even) * even, even];
}

/**
 * A second way to set a typed number. The field beside it is the same control for keyboards and screen readers, so
 * the slider is hidden from both. A value outside the range stays as typed: the thumb just rests at the end.
 */
export function Slider({ f, raw, prefs, onInput }: { f: NumberField; raw: Raw; prefs: Prefs; onInput: (change: Raw) => void }) {
  const [from, to, step] = sliderRange(f, raw, prefs);
  const feet = unitOf(f, raw, prefs.units) === 'ft+in';
  const typed = (key: string) => parseNumber(raw[key] || '0', prefs.format)?.toNumber() ?? from;
  const now = Math.min(to, Math.max(from, feet ? typed(f.id) * 12 + typed(`${f.id}_in`) : typed(f.id)));
  const text = (v: number) => String(+v.toFixed(4)).replace('.', prefs.format === 'point' ? '.' : ',');
  return (
    <input
      class="slide" type="range" aria-hidden="true" tabIndex={-1} data-slide={f.id}
      min={from} max={to} step={step} value={now}
      style={{ '--p': `${((now - from) / (to - from)) * 100}%` }}
      onInput={(e) => {
        const v = +e.currentTarget.value;
        onInput(feet ? { [f.id]: String(Math.floor(v / 12)), [`${f.id}_in`]: String(v % 12) } : { [f.id]: text(v) });
      }}
      onChange={() => feedback()}
    />
  );
}
