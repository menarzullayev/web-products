import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fill, formatVal, fullText, type Prefs, type Val } from '@wp/calc';
import { evaluateLines, Undo, type Line } from '@wp/calc/core/notebook';
import { DEFAULTS, feedback, getSettings, prefsFor, storage, track } from '../settings.ts';
import type { CalculatorProps } from './Calculator.tsx';
import { Icon } from './Icon.tsx';
import { loadMath, MathInput, type InputApi, type MathInputProps } from './MathInput.tsx';
import { Pad } from './Pad.tsx';
import { translator, type T } from './text.ts';

interface Row { id: number; text: string }
interface Page { rows: Row[]; mode: 'deg' | 'rad' }
const KEY = 'wp.notebook';
const MAX_LINES = 100;
let nextId = 1;
const rowsOf = (texts: string[]): Row[] => (texts.length ? texts : ['']).slice(0, MAX_LINES).map((text) => ({ id: nextId++, text: text.slice(0, 500) }));

function saved(): Page | null {
  const v = storage.get(KEY) as { lines?: unknown; mode?: unknown } | null;
  if (!v || !Array.isArray(v.lines) || !v.lines.every((l) => typeof l === 'string')) return null;
  return { rows: rowsOf(v.lines as string[]), mode: v.mode === 'rad' ? 'rad' : 'deg' };
}
/** A shared link or a history entry: `expr` holds the lines. */
function linked(): Page | null {
  const q = new URLSearchParams(location.hash.slice(1));
  const expr = q.get('expr');
  if (!expr) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return { rows: rowsOf(expr.slice(0, 5000).split('\n')), mode: q.get('mode') === 'rad' ? 'rad' : 'deg' };
}

/** The scientific calculator as a page of lines. Everything stays editable, and later lines follow. */
export function Notebook({ def, labels, ui, lang, embed }: CalculatorProps) {
  const t = useMemo(() => translator(labels, ui), []);
  const book = useRef<Undo<Page>>(null as never);
  book.current ??= new Undo<Page>({ rows: rowsOf([def.fields[0]!.kind === 'expr' ? def.fields[0]!.default : '', 'ans÷2']).map((r, i) => ({ ...r, id: -1 - i })), mode: 'deg' });
  const [, redraw] = useState(0);
  const [prefs, setPrefs] = useState<Prefs>(() => prefsFor(lang, DEFAULTS));
  const [math, setMath] = useState<MathInputProps['math']>();
  const [natural, setNatural] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef(0);
  const wanted = useRef(0);
  const apis = useRef(new Map<number, { current: InputApi | null }>());
  const root = useRef<HTMLDivElement>(null);
  const { rows, mode } = book.current.now;
  const results = useMemo(() => evaluateLines(rows.map((r) => r.text), mode), [rows, mode]);
  const api = (id: number) => {
    let ref = apis.current.get(id);
    if (!ref) apis.current.set(id, (ref = { current: null }));
    return ref;
  };
  const focus = (i: number) => {
    active.current = i;
    const row = book.current.now.rows[i];
    if (!row) return;
    // A line that does not exist yet takes the focus as soon as it does
    wanted.current = row.id;
    api(row.id).current?.focus();
  };

  const keep = () => {
    if (!embed && getSettings().remember === 'on') storage.set(KEY, { lines: book.current.now.rows.map((r) => r.text), mode: book.current.now.mode });
    redraw((n) => n + 1);
  };
  const set = (next: Partial<Page>, key = '') => {
    setMessage('');
    book.current.set({ ...book.current.now, ...next }, key);
    keep();
  };

  useEffect(() => {
    const before = !embed && getSettings().remember === 'on' ? saved() : null;
    if (before) book.current = new Undo(before);
    const link = embed ? null : linked();
    // Opening a link replaces the page, so what was there can be brought back
    if (link) set(link);
    setPrefs(prefsFor(lang, getSettings()));
    const onSettings = () => setPrefs(prefsFor(lang, getSettings()));
    const onReset = () => clear();
    window.addEventListener('wp:settings', onSettings);
    window.addEventListener('wp:reset', onReset);
    root.current!.dataset.ready = '';
    redraw((n) => n + 1);
    if (!embed && storage.get('wp.natural') !== false) switchNatural(true, false);
    return () => {
      window.removeEventListener('wp:settings', onSettings);
      window.removeEventListener('wp:reset', onReset);
    };
  }, []);

  function switchNatural(on: boolean, store = true) {
    if (store) storage.set('wp.natural', on);
    if (!on) return setNatural(false);
    // Without the library (offline, blocked) plain text keeps working
    loadMath().then((m) => (setMath(() => m), setNatural(true)), () => store && setMessage(t('offlineError')));
  }
  const clear = () => {
    set({ rows: rowsOf(['']) });
    focus(0);
  };
  // Handlers read the live page, not the last drawn one: keys can come faster than the screen is redrawn
  const live = () => book.current.now.rows;
  const edit = (id: number, text: string) => set({ rows: live().map((r) => (r.id === id ? { ...r, text } : r)) }, `line ${id}`);
  const insert = (i: number) => {
    const rows = live();
    if (rows.length >= MAX_LINES) return;
    set({ rows: [...rows.slice(0, i), ...rowsOf(['']), ...rows.slice(i)] });
    focus(i);
  };
  const remove = (i: number) => {
    const rows = live();
    set({ rows: rows.length === 1 ? rowsOf(['']) : rows.filter((_, n) => n !== i) });
    focus(Math.max(0, i - 1));
  };
  const enter = (i: number) => {
    const rows = live();
    const line = evaluateLines(rows.map((r) => r.text), book.current.now.mode)[i];
    if (line?.ok) {
      track('calculate', { calculator: def.id });
      if (!embed && getSettings().remember === 'on') import('../store.ts').then((m) => m.remember({ calc: def.id, lang, values: { expr: rows.slice(0, i + 1).map((r) => r.text).join('\n').slice(-2000), mode }, shown: formatVal(value(line), prefs, t), id: `h${Date.now().toString(36)}` })).catch(() => {});
    }
    if (rows[i + 1] && !rows[i + 1]!.text) focus(i + 1);
    else if (rows[i]!.text || i < rows.length - 1) insert(i + 1);
  };
  const step = (back: boolean) => {
    if (back) book.current.undo();
    else book.current.redo();
    keep();
    focus(Math.min(active.current, book.current.now.rows.length - 1));
  };
  /** An operator at the start of a new line continues from the line above. */
  const continues = (action: string, i: number, empty = !rows[i]!.text) => empty && i > 0 && results.slice(0, i).findLast(Boolean)?.ok && /^([+×÷*/^%!]|\^2|frac)$/.test(action);
  const onKey = (i: number) => (e: KeyboardEvent, empty: boolean): boolean => {
    const command = e.ctrlKey || e.metaKey;
    if (command && e.key.toLowerCase() === 'z') return step(!e.shiftKey), true;
    if (command && e.key.toLowerCase() === 'y') return step(false), true;
    if (command || e.altKey) return false;
    if (e.key === 'Enter' || e.key === '=') return enter(i), true;
    if (e.key === 'Backspace' && empty && rows.length > 1) return remove(i), true;
    if (e.key === 'ArrowDown' && i < rows.length - 1 && !natural) return focus(i + 1), true;
    if (e.key === 'ArrowUp' && i > 0 && !natural) return focus(i - 1), true;
    if (continues(e.key, i, empty)) api(rows[i]!.id).current?.press('ans');
    return false;
  };
  const press = (action: string) => {
    const i = Math.min(active.current, rows.length - 1);
    if (action === 'enter') return enter(i);
    if (action === 'back' && !rows[i]!.text && rows.length > 1) return remove(i);
    const target = api(rows[i]!.id).current!;
    if (continues(action, i)) target.press('ans');
    // The second key must see the text that the first one left
    setTimeout(() => api(rows[i]!.id).current!.press(action));
  };
  const copyText = (text: string, done: string) => navigator.clipboard.writeText(text).then(() => setMessage(done), () => setMessage(text));
  const all = () => copyText(rows.map((r, i) => { const l = results[i]; return l?.ok ? `${shownText(r.text, prefs)} = ${formatVal(value(l), prefs, t)}` : shownText(r.text, prefs); }).join('\n'), t('copied'));
  const share = () => {
    track('share', { calculator: def.id });
    const q = new URLSearchParams({ expr: rows.map((r) => r.text).join('\n'), mode, _theme: document.documentElement.dataset.theme! });
    copyText(`${location.origin}${location.pathname}#${q}`, t('linkCopied'));
  };

  // On a phone the keypad covers the bottom: the line in use moves above it, also when its result appears
  useEffect(() => {
    if (root.current!.contains(document.activeElement)) document.activeElement!.closest('.line')?.scrollIntoView({ block: 'nearest' });
  });

  return (
    <div class="calc notebook" ref={root} data-calc={def.id} data-category={def.category}>
      <div class="notebook-bar">
        <div class="tabs" role="group" aria-label={t('mode')}>
          {(['deg', 'rad'] as const).map((m) => <button key={m} type="button" class="tab" aria-pressed={mode === m} data-mode={m} onClick={() => (feedback(), set({ mode: m }))}>{t(`mode.${m}`)}</button>)}
        </div>
        <span class="steps-pair">
          <button type="button" class="icon-btn" data-act="undo" aria-label={t('undo')} disabled={!book.current.canUndo} onClick={() => step(true)}><Icon name="undo" /></button>
          <button type="button" class="icon-btn" data-act="redo" aria-label={t('redo')} disabled={!book.current.canRedo} onClick={() => step(false)}><Icon name="redo" /></button>
        </span>
        <button type="button" class="btn btn-quiet" data-act="clear-all" onClick={clear}>{t('clearLines')}</button>
      </div>
      <ol class="lines card" aria-label={t('lines')}>
        {rows.map((row, i) => (
          <LineView key={row.id} n={i + 1} row={row} line={results[i]!} prefs={prefs} t={t} math={natural ? math : undefined} api={api(row.id)} only={rows.length === 1}
            onText={(text) => edit(row.id, text)} onFocus={() => ((active.current = i), (wanted.current = 0))} onMount={() => wanted.current === row.id && api(row.id).current!.focus()} onKey={onKey(i)} onRemove={() => remove(i)} onCopy={(text) => copyText(text, t('copied'))} />
        ))}
      </ol>
      <p class="result-message" role="status">{message}</p>
      <Pad own={[['n!', '!', 'fn'], ['|x|', 'abs(', 'fn'], ['ans', 'ans', 'fn'], ['C', 'clear', 'fn']]} enter="=" comma={prefs.format !== 'point'} t={t} onPress={press} />
      <div class="calc-tools">
        {!embed && <button type="button" class="btn btn-quiet" data-act="natural" aria-pressed={natural} onClick={() => switchNatural(!natural)}>{t(natural ? 'plainEntry' : 'naturalEntry')}</button>}
        <button type="button" class="btn btn-quiet" data-act="copy" onClick={all}><Icon name="copy" />{t('copyAll')}</button>
        {!embed && <button type="button" class="btn btn-quiet" data-act="share" onClick={share}><Icon name="share" />{t('share')}</button>}
        <button type="button" class="btn btn-quiet" data-act="print" onClick={() => window.print()}><Icon name="print" />{t('print')}</button>
      </div>
    </div>
  );
}

const value = (l: Extract<Line, { ok: true }>): Val => ({ kind: 'number', v: l.v });
const shownText = (s: string, p: Prefs) => (p.format === 'point' ? s : s.replace(/\./g, ','));

interface LineProps extends Pick<MathInputProps, 'math' | 'api' | 'onText' | 'onFocus' | 'onMount' | 'onKey' | 'prefs'> { n: number; row: Row; line: Line; t: T; only: boolean; onRemove: () => void; onCopy: (text: string) => void }
function LineView({ n, row, line, prefs, t, only, onRemove, onCopy, ...input }: LineProps) {
  const [open, setOpen] = useState(false);
  const short = line?.ok ? formatVal(value(line), prefs, t) : '';
  const full = line?.ok ? fullText(value(line), prefs, t) : null;
  const shown = open && full ? full : short;
  const id = `line-${n}`;
  const error = line && !line.ok ? line.error : '';
  return (
    <li class="line" data-line={n} data-state={line ? (line.ok ? 'ok' : 'error') : 'empty'}>
      <div class="line-row">
        <MathInput id={id} label={t('line', { n: String(n) })} value={row.text} prefs={prefs} invalid={error && `${id}-err`} {...input} />
        <button type="button" class="icon-btn row-remove-line" aria-label={t('removeLine', { n: String(n) })} disabled={only && !row.text} onClick={onRemove}><span aria-hidden="true">×</span></button>
      </div>
      {line?.ok && (
        <button type="button" class="line-result" title={t('allDigits')} onClick={() => (setOpen(!open && !!full), onCopy(full ?? short))}>
          <span aria-hidden="true">{full && !open ? '≈' : '='} </span><output>{shown}</output>
        </button>
      )}
      {error && <p class={error === 'incomplete' ? 'field-hint' : 'field-error'} id={`${id}-err`}>{t(`err.${error}`)}</p>}
      {line?.ok && line.notes.map((x, i) => typeof x !== 'string' && <p key={i} class="field-hint">{fill(t(`note.${x.key}`), Object.fromEntries(Object.entries(x.vars).map(([k, v]) => [k, formatVal(v, prefs, t)])))}</p>)}
    </li>
  );
}
