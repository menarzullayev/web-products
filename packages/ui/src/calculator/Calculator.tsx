import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { activeFields, changeUnit, defaultRaw, fill, formatVal, fullText, reformat, rescaleExamples, run, switchUnits, templateVars, toIso, today, type CalcDef, type Outcome, type Prefs, type Raw, type Result } from '@wp/calc';
import { DEFAULTS, feedback, getSettings, overrideSettings, prefsFor, scaleOf, setSettings, SETTINGS, track, type Lang } from '../settings.ts';
import { keepLast, lastValues, valuesFor } from '../values.ts';
import { Fields, type FieldProps } from './Fields.tsx';
import { Icon } from './Icon.tsx';
import type { SentenceProps } from './Sentences.tsx';
import { translator, type Labels, type T } from './text.ts';

export interface CalculatorProps {
  def: CalcDef;
  labels: Labels;
  ui: Labels;
  lang: Lang;
  name: string;
  /** Date used in the static HTML; replaced by the visitor's own date at once. */
  builtOn: string;
  embed?: boolean;
  Keypad?: FieldProps['Keypad'];
  Rows?: FieldProps['Rows'];
  Slider?: FieldProps['Slider'];
  Sentences?: ComponentType<SentenceProps>;
}
/** What the lazily loaded parts receive. */
export interface ExtraProps extends CalculatorProps {
  raw: Raw;
  result: Result;
  prefs: Prefs;
  t: T;
  root: HTMLElement;
  input: Record<string, any>;
  onInput: (change: Raw) => void;
}
type Ok = Extract<Outcome, { ok: true }>;

const canonical = (def: CalcDef, raw: Raw, p: Prefs): Raw => ({ ...reformat(def, raw, p.format, 'point'), ...(def.usesUnits ? { _units: p.units } : {}) });

export function Calculator(props: CalculatorProps) {
  const { def, labels, ui, lang, embed } = props;
  const t = useMemo(() => translator(labels, ui), []);
  const start = () => ({ ...prefsFor(lang, DEFAULTS), moneyScale: scaleOf(prefsFor(lang, DEFAULTS).currency) });
  const [state, setState] = useState(() => ({ prefs: prefsFor(lang, DEFAULTS), raw: defaultRaw(def, { ...start(), todayIso: props.builtOn }) }));
  const { raw, prefs } = state;
  const [message, setMessage] = useState('');
  const [Extra, setExtra] = useState<Record<'View' | 'Compare', ComponentType<ExtraProps>> | null>(null);
  const [canFloat, setCanFloat] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const saved = useRef<{ id: string; at: number } | null>(null);
  const isPrivate = def.category === 'health';

  const typed = useRef(new Set<string>());
  const [allDigits, setAllDigits] = useState(false);
  const examples = (p: Prefs) => defaultRaw(def, { ...p, moneyScale: scaleOf(p.currency), todayIso: toIso(today()) });

  /** Values stored elsewhere are canonical; show them in the visitor's format and units. */
  const load = (values: Raw, p: Prefs): Raw => {
    const { _units, ...rest } = values;
    const units = (_units as Prefs['units']) ?? p.units;
    const base = defaultRaw(def, { ...p, units, moneyScale: scaleOf(p.currency), todayIso: toIso(today()) });
    return switchUnits(def, { ...base, ...reformat(def, rest, 'point', p.format) }, { ...p, units }, p.units);
  };

  useEffect(() => {
    let shared: Raw = {};
    const hash = new URLSearchParams(location.hash.slice(1));
    if (!embed && hash.size) {
      shared = valuesFor(def, Object.fromEntries(hash));
      if (shared._units) overrideSettings({ units: shared._units });
      // The fragment is removed at once, so nothing that loads later can read it
      if (Object.keys(shared).length || hash.has('_theme')) history.replaceState(null, '', location.pathname + location.search);
    }
    const p = prefsFor(lang, getSettings());
    const last = !embed && !isPrivate && getSettings().remember === 'on' ? valuesFor(def, lastValues(def.id)) : {};
    setState({ prefs: p, raw: load(Object.keys(shared).length ? shared : last, p) });
    setCanFloat('documentPictureInPicture' in window && !embed);
    root.current!.dataset.ready = '';

    const onSettings = () =>
      setState((s) => {
        const next = prefsFor(lang, getSettings());
        const now = next.currency === s.prefs.currency ? s.raw : rescaleExamples(def, s.raw, examples(s.prefs), examples({ ...s.prefs, currency: next.currency }), typed.current);
        const inUnits = switchUnits(def, now, s.prefs, next.units);
        return { prefs: next, raw: reformat(def, inUnits, s.prefs.format, next.format) };
      });
    const onReset = () => reset();
    window.addEventListener('wp:settings', onSettings);
    window.addEventListener('wp:reset', onReset);
    return () => {
      window.removeEventListener('wp:settings', onSettings);
      window.removeEventListener('wp:reset', onReset);
    };
  }, []);

  const out = useMemo(() => run(def, raw, prefs), [raw, prefs]);
  const short = out.ok ? formatVal(out.result.main, prefs, t) : '';
  const full = out.ok ? fullText(out.result.main, prefs, t) : null;
  const shown = allDigits && full ? full : short;
  // 28 digits is where even the full text is cut
  const rounded = full && (!allDigits || full.replace(/\D/g, '').length > 27);
  const drawn = rounded ? `≈${shown}` : shown;

  const save = () => {
    if (!out.ok || embed || !touched.current) return;
    track('calculate', { calculator: def.id });
    if (isPrivate || getSettings().remember !== 'on') return;
    const values = canonical(def, raw, prefs);
    keepLast(def.id, values);
    // Corrections within a few seconds belong to the same calculation
    const now = Date.now();
    const recent = saved.current && now - saved.current.at < 10_000 ? saved.current.id : undefined;
    const id = recent ?? `h${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    saved.current = { id, at: now };
    import('../store.ts').then((m) => m.remember({ calc: def.id, lang, values, shown, id })).catch(() => {});
  };
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(save, 1500);
    return () => clearTimeout(timer);
  }, [raw]);

  const change = (c: Raw) => {
    touched.current = true;
    for (const k of Object.keys(c)) typed.current.add(k);
    setAllDigits(false);
    setMessage('');
    setState((s) => ({ ...s, raw: { ...s.raw, ...c } }));
  };
  const unit = (id: string, to: string) => {
    touched.current = true;
    setState((s) => ({ ...s, raw: changeUnit(def, s.raw, s.prefs, id, to) }));
  };
  const reset = () => {
    setMessage('');
    typed.current.clear();
    setState((s) => ({ ...s, raw: load({}, s.prefs) }));
  };
  const enter = () => {
    save();
    const expr = def.fields.find((f) => f.kind === 'expr');
    if (expr && out.ok && out.result.main.kind === 'number') {
      const v = out.result.main.v.toSignificantDigits(15).toString().replace('e+', '×10^').replace('e-', '×10^-');
      change({ [expr.id]: prefs.format === 'point' ? v : v.replace('.', ',') });
    } else root.current!.querySelector<HTMLElement>('.result')?.focus();
  };

  const cards = !!def.solve || (out.ok && !!(out.result.table || out.result.chart || out.result.scale || out.result.parts));
  const needsExtra = out.ok && (cards || !!def.compare) && !embed;
  useEffect(() => {
    if (needsExtra && !Extra) import('./Extra.tsx').then((m) => setExtra({ View: m.Extra, Compare: m.Compare }), () => setMessage(t('offlineError')));
  }, [needsExtra]);

  const act = async (name: 'copy' | 'share' | 'image' | 'print' | 'csv' | 'float') => {
    feedback();
    if (!out.ok) return;
    try {
      const actions = await import('./actions.ts');
      const caption = captionOf(def, raw, out, prefs, t);
      setMessage(await actions[name]({ ...props, raw: canonical(def, raw, prefs), result: out.result, shown, caption, prefs, t, root: root.current! }));
    } catch {
      setMessage(t('offlineError'));
    }
  };
  const extra = out.ok && Extra && needsExtra ? { ...props, raw, input: out.input, result: out.result, prefs, t, root: root.current!, onInput: change } : null;
  const numeric = out.ok && ['number', 'percent', 'money', 'quantity'].includes(out.result.main.kind);

  return (
    <div class="calc" ref={root} data-calc={def.id} data-category={def.category}>
      <div class="calc-main">
        {def.modes && (
          <div class="tabs" role="group" aria-label={t('mode')}>
            {def.modes.map((m) => (
              <button key={m} type="button" class="tab" aria-pressed={raw.mode === m} data-mode={m} onClick={() => (feedback(), change({ mode: m }))}>
                {t(`mode.${m}`)}
              </button>
            ))}
          </div>
        )}
        {def.usesUnits && (
          <div class="segmented units" role="group" aria-label={t('units')}>
            {(['metric', 'imperial'] as const).map((u) => (
              <button key={u} type="button" class="seg" aria-pressed={prefs.units === u} data-units={u} onClick={() => setSettings({ units: u })}>{t(u)}</button>
            ))}
          </div>
        )}
        <Fields Keypad={props.Keypad} Rows={props.Rows} Slider={props.Slider} def={def} raw={raw} errors={out.ok ? {} : out.errors} prefs={prefs} t={t} onInput={change} onEnter={enter} onUnit={unit} />
        <section class="result" aria-label={t('result')} tabIndex={-1} data-state={out.ok ? 'ok' : 'none'}>
          <div class="result-live" role="status">
            {out.ok ? (
              <>
                <p class="result-label">{labels[`out.${out.result.main.key}`] ?? t('result')}</p>
                <output class="result-value" data-long={drawn.length > 14 && drawn.includes(' ') ? '' : undefined} style={{ '--n': Math.max(...drawn.split(' ').map((w) => w.length)) }}>{drawn}</output>
                {full && (
                  <button type="button" class="digits" data-act="digits" aria-pressed={allDigits} onClick={() => { setAllDigits(!allDigits); if (!allDigits) navigator.clipboard?.writeText(full).then(() => setMessage(t('copied')), () => {}); }}>
                    {t(allDigits ? 'fewerDigits' : 'allDigits')}
                  </button>
                )}
                {out.result.caption && <p class="result-caption">{captionOf(def, raw, out, prefs, t)}</p>}
              </>
            ) : (
              <p class="result-empty">{out.message ? t(`err.${out.message}`) : t('empty')}</p>
            )}
          </div>
          {out.ok && !!out.result.more?.length && (
            <dl class="result-more">
              {out.result.more.map((o) => (
                <div key={o.key} data-out={o.key}>
                  <dt>{t(`out.${o.key}`)}</dt>
                  <dd>{formatVal(o, prefs, t)}</dd>
                </div>
              ))}
            </dl>
          )}
          {!embed && (
            <div class="result-actions">
              <button type="button" class="btn btn-primary" data-act="copy" disabled={!out.ok} onClick={() => act('copy')}><Icon name="copy" />{t('copy')}</button>
              <button type="button" class="btn" data-act="share" disabled={!out.ok} onClick={() => act('share')}><Icon name="share" />{t('share')}</button>
            </div>
          )}
          <p class="result-message" role="status">{message}</p>
        </section>
        {out.ok && out.result.notes?.map((n) => (typeof n === 'string' ? <p key={n} class="note">{t(`note.${n}`)}</p> : <p key={n.key} class="note">{fill(t(`note.${n.key}`), Object.fromEntries(Object.entries(n.vars).map(([k, v]) => [k, formatVal(v, prefs, t)])))}</p>))}
        <div class="calc-tools">
          {numeric && (
            <label class="tool-select">
              <span>{t('decimals')}</span>
              <select value={prefs.decimals} onChange={(e) => setSettings({ decimals: e.currentTarget.value })}>
                {SETTINGS.decimals.map((d) => <option key={d} value={d} selected={d === prefs.decimals}>{d === 'auto' ? t('auto') : d}</option>)}
              </select>
            </label>
          )}
          <button type="button" class="btn btn-quiet" data-act="reset" onClick={reset}><Icon name="reset" />{t('reset')}</button>
          {!embed && (
            <>
              <button type="button" class="btn btn-quiet" data-act="print" onClick={() => act('print')}><Icon name="print" />{t('print')}</button>
              <button type="button" class="btn btn-quiet" data-act="image" onClick={() => act('image')}><Icon name="image" />{t('image')}</button>
              {out.ok && out.result.table && <button type="button" class="btn btn-quiet" data-act="csv" onClick={() => act('csv')}><Icon name="csv" />{t('csv')}</button>}
              {canFloat && <button type="button" class="btn btn-quiet" data-act="float" onClick={() => act('float')}><Icon name="float" />{t('float')}</button>}
            </>
          )}
        </div>
      </div>
      {def.compare && !embed && <div class="compare-slot">{extra && Extra && <Extra.Compare {...extra} />}</div>}
      {props.Sentences && out.ok && <props.Sentences def={def} raw={raw} prefs={prefs} t={t} onInput={change} />}
      {out.ok && !!out.result.steps?.length && <Steps def={def} raw={raw} out={out} prefs={prefs} t={t} />}
      {cards && !embed && <div class="extra">{extra && Extra && <Extra.View {...extra} />}</div>}
    </div>
  );
}

const captionOf = (def: CalcDef, raw: Raw, out: Ok, p: Prefs, t: T) =>
  out.result.caption ? fill(t(`cap.${out.result.caption}`), templateVars(activeFields(def, raw), raw, out, p, t)) : '';

function Steps({ def, raw, out, prefs, t }: { def: CalcDef; raw: Raw; out: Ok; prefs: Prefs; t: T }) {
  const vars = templateVars(activeFields(def, raw), raw, out, prefs, t);
  return (
    <details class="card steps" open={!def.stepsClosed}>
      <summary><h2>{t('steps')}</h2></summary>
      <ol>
        {out.result.steps!.map((s, i) => {
          const own = { ...vars, ...Object.fromEntries(Object.entries(s.vars ?? {}).map(([k, v]) => [k, formatVal(v, prefs, t)])) };
          return (
            <li key={i}>
              {s.key && <p class="step-text">{fill(t(`step.${s.key}`), own)}</p>}
              {s.expr && <p class="step-expr">{fill(s.expr, own)}</p>}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
