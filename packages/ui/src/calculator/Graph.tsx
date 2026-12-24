import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CalcError, D, formatNumber, parseNumber, toInputText, type Prefs } from '@wp/calc';
import { compile, extrema, intersections, roots, sample, ticks, type Fn, type Point } from '@wp/calc/core/graph';
import { Undo } from '@wp/calc/core/notebook';
import { DEFAULTS, feedback, getSettings, prefsFor, storage, track } from '../settings.ts';
import type { CalculatorProps } from './Calculator.tsx';
import { Icon } from './Icon.tsx';
import { loadMath, MathInput, type InputApi, type MathInputProps } from './MathInput.tsx';
import { Pad } from './Pad.tsx';
import { translator, type T } from './text.ts';

interface Curve { id: number; text: string; hidden: boolean }
interface Page { curves: Curve[]; mode: 'rad' | 'deg' }
/** Centre of the picture and the visible width and height, in graph units. */
interface Box { x: number; y: number; w: number; h: number }
interface Drawn { curve: Curve; f: Fn | null; error: string; color: string }

const KEY = 'wp.graph';
const MAX_CURVES = 10;
const HOME = 20;
// Ten colours that differ in lightness as well as in hue, for light and dark backgrounds
const LIGHT = ['#c2410c', '#1d4ed8', '#15803d', '#9333ea', '#be123c', '#0e7490', '#854d0e', '#4338ca', '#4d7c0f', '#a21caf'];
const DARK = ['#fb923c', '#60a5fa', '#4ade80', '#c084fc', '#fb7185', '#22d3ee', '#facc15', '#a5b4fc', '#a3e635', '#f0abfc'];
let nextId = 1;
const curvesOf = (texts: string[]): Curve[] => (texts.length ? texts : ['']).slice(0, MAX_CURVES).map((text) => ({ id: nextId++, text: text.slice(0, 500), hidden: false }));

function saved(): Page | null {
  const v = storage.get(KEY) as { curves?: unknown; mode?: unknown } | null;
  if (!v || !Array.isArray(v.curves) || !v.curves.length || !v.curves.every((c) => c && typeof c.text === 'string')) return null;
  const curves = curvesOf(v.curves.map((c) => c.text));
  curves.forEach((c, i) => (c.hidden = (v.curves as { hidden?: unknown }[])[i]!.hidden === true));
  return { curves, mode: v.mode === 'deg' ? 'deg' : 'rad' };
}
/** Links hold the functions, one per line, and the visible part of the plane. */
function linked(): { page: Page; box?: Box } | null {
  const q = new URLSearchParams(location.hash.slice(1));
  const expr = q.get('expr');
  if (!expr) return null;
  history.replaceState(null, '', location.pathname + location.search);
  const v = (q.get('view') ?? '').split(',').map(Number);
  const good = v.length === 4 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 1e12) && v[2]! > 1e-9 && v[3]! > 1e-9;
  return { page: { curves: curvesOf(expr.slice(0, 6000).split('\n')), mode: q.get('mode') === 'deg' ? 'deg' : 'rad' }, box: good ? { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! } : undefined };
}

export function Graph({ def, labels, ui, lang, embed }: CalculatorProps) {
  const t = useMemo(() => translator(labels, ui), []);
  const book = useRef<Undo<Page>>(null as never);
  book.current ??= new Undo<Page>({ curves: [{ id: -1, text: def.fields[0]!.kind === 'expr' ? def.fields[0]!.default : '', hidden: false }], mode: 'rad' });
  const [, redraw] = useState(0);
  const [prefs, setPrefs] = useState<Prefs>(() => prefsFor(lang, DEFAULTS));
  const [math, setMath] = useState<MathInputProps['math']>();
  const [natural, setNatural] = useState(false);
  const [message, setMessage] = useState('');
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: HOME, h: HOME });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [trace, setTrace] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [look, setLook] = useState(0);
  const [ready, setReady] = useState(false);
  const [padOpen, setPadOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(0);
  const apis = useRef(new Map<number, { current: InputApi | null }>());
  const root = useRef<HTMLDivElement>(null);
  const { curves, mode } = book.current.now;
  const dark = ready && document.documentElement.dataset.mode === 'dark';
  const at = Math.min(active, curves.length - 1);

  const drawn = useMemo<Drawn[]>(() => curves.map((curve, i) => {
    const color = (dark ? DARK : LIGHT)[i]!;
    if (!curve.text.trim()) return { curve, f: null, error: '', color };
    try {
      return { curve, f: compile(curve.text, mode), error: '', color };
    } catch (e) {
      return { curve, f: null, error: e instanceof CalcError ? e.key : 'syntax', color };
    }
  }), [curves, mode, dark]);
  const visible = drawn.filter((d) => d.f && !d.curve.hidden);
  const n = (v: number) => formatNumber(D(v).toSignificantDigits(6), { ...prefs, decimals: 'auto' });
  const api = (id: number) => {
    let ref = apis.current.get(id);
    if (!ref) apis.current.set(id, (ref = { current: null }));
    return ref;
  };
  const focus = (i: number) => {
    setActive(i);
    const curve = book.current.now.curves[i];
    if (!curve) return;
    wanted.current = curve.id;
    api(curve.id).current?.focus();
  };

  const keep = () => {
    if (!embed && getSettings().remember === 'on') storage.set(KEY, { curves: book.current.now.curves.map(({ text, hidden }) => ({ text, hidden })), mode: book.current.now.mode });
    redraw((x) => x + 1);
  };
  const set = (next: Partial<Page>, key = '') => {
    setMessage('');
    book.current.set({ ...book.current.now, ...next }, key);
    keep();
  };
  /** Equal steps on both axes, so a circle would look round. */
  const home = (s = size) => setBox({ x: 0, y: 0, w: HOME, h: s.w ? (HOME * s.h) / s.w : HOME });

  useEffect(() => {
    const before = !embed && getSettings().remember === 'on' ? saved() : null;
    if (before) book.current = new Undo(before);
    const link = embed ? null : linked();
    if (link) set(link.page);
    const el = canvas.current!;
    let first = true;
    const measure = new ResizeObserver(() => {
      const s = { w: el.clientWidth, h: el.clientHeight };
      if (!s.w || !s.h) return;
      setSize(s);
      if (first) {
        first = false;
        if (link?.box) setBox(link.box);
        else home(s);
      } else setBox((b) => ({ ...b, h: (b.w * s.h) / s.w }));
    });
    measure.observe(el);
    const onSettings = () => {
      setPrefs(prefsFor(lang, getSettings()));
      setLook((x) => x + 1);
    };
    const onReset = () => clear();
    onSettings();
    setReady(true);
    window.addEventListener('wp:settings', onSettings);
    window.addEventListener('wp:reset', onReset);
    // The theme stylesheet can arrive after the change of theme
    const theme = new MutationObserver(() => setTimeout(() => setLook((x) => x + 1), 250));
    theme.observe(document.documentElement, { attributes: true });
    root.current!.dataset.ready = '';
    if (!embed && storage.get('wp.natural') !== false) switchNatural(true, false);
    return () => {
      measure.disconnect();
      theme.disconnect();
      window.removeEventListener('wp:settings', onSettings);
      window.removeEventListener('wp:reset', onReset);
    };
  }, []);

  function switchNatural(on: boolean, store = true) {
    if (store) storage.set('wp.natural', on);
    if (!on) return setNatural(false);
    loadMath().then((m) => (setMath(() => m), setNatural(true)), () => store && setMessage(t('offlineError')));
  }
  const clear = () => {
    set({ curves: curvesOf(['']) });
    setTrace(null);
    focus(0);
  };
  // Handlers read the live page, not the last drawn one: keys can come faster than the screen is redrawn
  const live = () => book.current.now.curves;
  const edit = (id: number, text: string) => set({ curves: live().map((c) => (c.id === id ? { ...c, text } : c)) }, `curve ${id}`);
  const add = () => {
    const curves = live();
    if (curves.length >= MAX_CURVES) return;
    set({ curves: [...curves, ...curvesOf([''])] });
    focus(curves.length);
  };
  const remove = (i: number) => {
    const curves = live();
    set({ curves: curves.length === 1 ? curvesOf(['']) : curves.filter((_, k) => k !== i) });
    setActive(Math.max(0, i - 1));
  };
  const step = (back: boolean) => {
    if (back) book.current.undo();
    else book.current.redo();
    keep();
  };
  const enter = (i: number) => {
    const curves = live();
    if (drawn[i]?.f) {
      track('calculate', { calculator: def.id });
      if (!embed && getSettings().remember === 'on') import('../store.ts').then((m) => m.remember({ calc: def.id, lang, values: { expr: curves.map((c) => c.text).join('\n').slice(0, 2000), mode }, shown: `y = ${curves[i]!.text}`.slice(0, 80), id: `h${Date.now().toString(36)}` })).catch(() => {});
    }
    if (i < curves.length - 1) focus(i + 1);
    else if (curves[i]!.text) add();
  };
  const onKey = (i: number) => (e: KeyboardEvent): boolean => {
    const command = e.ctrlKey || e.metaKey;
    if (command && e.key.toLowerCase() === 'z') return step(!e.shiftKey), true;
    if (command && e.key.toLowerCase() === 'y') return step(false), true;
    if (e.key === 'Enter') return enter(i), true;
    return false;
  };

  const zoom = (k: number, px = 0.5, py = 0.5) =>
    setBox((b) => {
      const [w, h] = [b.w * k, b.h * k];
      if (w < 1e-6 || w > 1e9 || h < 1e-9 || h > 1e12) return b;
      return { w, h, x: b.x + (px - 0.5) * (b.w - w), y: b.y - (py - 0.5) * (b.h - h) };
    });
  /** Height that shows the visible part of every curve; poles are left out by dropping the outermost values. */
  const fit = () => {
    const ys = visible.flatMap((d) => Array.from({ length: 301 }, (_, i) => d.f!(box.x + box.w * (i / 300 - 0.5)))).filter(Number.isFinite).sort((a, b) => a - b);
    if (!ys.length) return;
    const [low, high] = [ys[Math.floor(ys.length * 0.02)]!, ys[Math.ceil(ys.length * 0.98) - 1]!];
    const h = (high - low || 2) * 1.25;
    setBox({ ...box, y: (low + high) / 2, h });
  };

  const paint = (c: CanvasRenderingContext2D, W: number, H: number, words: boolean) => {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string) => css.getPropertyValue(name).trim();
    const X = (x: number) => ((x - box.x) / box.w + 0.5) * W;
    const Y = (y: number) => Math.max(-9999, Math.min(9999, (0.5 - (y - box.y) / box.h) * H));
    const [x0, x1, y0, y1] = [box.x - box.w / 2, box.x + box.w / 2, box.y - box.h / 2, box.y + box.h / 2];
    c.fillStyle = v('--surface');
    c.fillRect(0, 0, W, H);
    c.font = `12px ${v('--font') || 'sans-serif'}`;
    c.lineWidth = 1;
    const line = (a: number, b: number, d: number, e: number) => {
      c.beginPath();
      c.moveTo(a, b);
      c.lineTo(d, e);
      c.stroke();
    };
    const xs = ticks(x0, x1, W / 80);
    const ysTicks = ticks(y0, y1, H / 60);
    c.strokeStyle = v('--border');
    for (const x of xs) line(X(x), 0, X(x), H);
    for (const y of ysTicks) line(0, Y(y), W, Y(y));
    c.strokeStyle = v('--muted');
    c.lineWidth = 1.5;
    line(0, Y(0), W, Y(0));
    line(X(0), 0, X(0), H);
    // Numbers stay at the edge when an axis is outside the picture
    const under = Math.min(Math.max(Y(0) + 15, 15), H - 6);
    const beside = Math.min(Math.max(X(0) - 6, 34), W - 4);
    const label = (s: string, x: number, y: number, align: CanvasTextAlign) => {
      c.textAlign = align;
      c.lineWidth = 3;
      c.strokeStyle = v('--surface');
      c.strokeText(s, x, y);
      c.fillStyle = v('--muted');
      c.fillText(s, x, y);
    };
    for (const x of xs) if (x && X(x) > 14 && X(x) < W - 14) label(n(x), X(x), under, 'center');
    for (const y of ysTicks) if (y && Y(y) > 10 && Y(y) < H - 10) label(n(y), beside, Y(y) + 4, 'right');

    c.lineJoin = 'round';
    for (const d of visible) {
      c.strokeStyle = d.color;
      c.lineWidth = d === drawn[at] ? 3 : 2.25;
      for (const piece of sample(d.f!, x0, x1, box.h, Math.min(2000, Math.round(W * 1.5)))) {
        c.beginPath();
        piece.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y))));
        c.stroke();
      }
    }
    const dot = (p: Point, color: string, r: number) => {
      if (p.y < y0 || p.y > y1) return;
      c.beginPath();
      c.arc(X(p.x), Y(p.y), r, 0, 7);
      c.fillStyle = color;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = v('--surface');
      c.stroke();
    };
    for (const s of special) dot(s, v('--muted'), 4.5);
    if (words) visible.forEach((d, i) => {
      c.textAlign = 'left';
      c.font = `600 15px ${v('--font-num') || 'monospace'}`;
      c.lineWidth = 4;
      c.strokeStyle = v('--surface');
      const s = `y = ${d.curve.text.replace(/^\s*(y|f\(x\))\s*=\s*/i, '')}`.slice(0, 60);
      c.strokeText(s, 14, 26 + i * 22);
      c.fillStyle = d.color;
      c.fillText(s, 14, 26 + i * 22);
    });
    else if (trace !== null) {
      const f = drawn[at]?.f;
      c.lineWidth = 1;
      c.strokeStyle = v('--text');
      c.setLineDash([4, 4]);
      line(X(trace), 0, X(trace), H);
      c.setLineDash([]);
      if (f && Number.isFinite(f(trace))) dot({ x: trace, y: f(trace) }, drawn[at]!.color, 6);
    }
  };

  const [x0, x1] = [box.x - box.w / 2, box.x + box.w / 2];
  // Searched when the picture rests, so dragging stays smooth
  const [found, setFound] = useState<{ roots: [Drawn, number[]][]; turns: [Drawn, ReturnType<typeof extrema>][]; cross: [Drawn, Drawn, Point[]][] }>({ roots: [], turns: [], cross: [] });
  const special = [...found.roots.flatMap(([d, xs]) => xs.map((x) => ({ x, y: d.f!(x) || 0 }))), ...found.turns.flatMap(([, p]) => p), ...found.cross.flatMap(([, , p]) => p)];
  useEffect(() => {
    if (!size.w) return;
    const timer = setTimeout(() => setFound({
      roots: visible.map((d) => [d, roots(d.f!, x0, x1)]),
      turns: visible.map((d) => [d, extrema(d.f!, x0, x1)]),
      cross: visible.flatMap((a, i) => visible.slice(i + 1).map((b) => [a, b, intersections(a.f!, b.f!, x0, x1)] as [Drawn, Drawn, Point[]])),
    }), 180);
    return () => clearTimeout(timer);
  }, [drawn, x0, x1, size.w]);

  useEffect(() => {
    if (!size.w) return;
    const frame = requestAnimationFrame(() => {
      const el = canvas.current;
      if (!el) return;
      const ratio = Math.min(devicePixelRatio || 1, 3);
      el.width = Math.round(size.w * ratio);
      el.height = Math.round(size.h * ratio);
      const c = el.getContext('2d')!;
      c.scale(ratio, ratio);
      paint(c, size.w, size.h, false);
      el.dataset.painted = '';
    });
    return () => cancelAnimationFrame(frame);
  }, [drawn, box, size, trace, at, found, look, prefs]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const place = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const toX = (px: number) => box.x + (px - 0.5) * box.w;
  /** Follows the pointer, and catches a marked point that is close to it. */
  const follow = (px: number) => {
    const x = toX(px);
    const near = special.filter((p) => Math.abs(p.x - x) < box.w / 60 && Math.abs((drawn[at]?.f?.(p.x) ?? NaN) - p.y) < box.h / 1000).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    setTrace(near ? near.x : D(x).toSignificantDigits(Math.max(3, Math.ceil(Math.log10(Math.abs(x) / (box.w / size.w)) || 3))).toNumber());
  };
  const onDown = (e: PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, place(e));
    moved.current = 0;
  };
  const onMove = (e: PointerEvent) => {
    const now = place(e);
    const was = pointers.current.get(e.pointerId);
    if (!was) return e.pointerType === 'mouse' ? follow(now.x) : undefined;
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    if (other) {
      const before = Math.hypot((was.x - other.x) * size.w, (was.y - other.y) * size.h);
      const after = Math.hypot((now.x - other.x) * size.w, (now.y - other.y) * size.h);
      if (before > 10 && after > 10) zoom(before / after, (now.x + other.x) / 2, (now.y + other.y) / 2);
      moved.current = 99;
    }
    moved.current += Math.abs(now.x - was.x) * size.w + Math.abs(now.y - was.y) * size.h;
    if (moved.current > 4) setBox((b) => ({ ...b, x: b.x - (now.x - was.x) * b.w * (other ? 0.5 : 1), y: b.y + (now.y - was.y) * b.h * (other ? 0.5 : 1) }));
  };
  const onUp = (e: PointerEvent) => {
    if (pointers.current.delete(e.pointerId) && moved.current <= 4) follow(place(e).x);
  };
  useEffect(() => {
    // Preact adds wheel listeners as passive, and this one has to stop the page from scrolling
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = place(e);
      zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) / 300), p.x, p.y);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (by && e.shiftKey && by[0]) setTrace((x) => Number(((x ?? box.x) + (by[0]! * box.w) / 100).toPrecision(10)));
    else if (by) setBox((b) => ({ ...b, x: b.x + (by[0]! * b.w) / 10, y: b.y + (by[1]! * b.h) / 10 }));
    else if (e.key === '+' || e.key === '=') zoom(0.8);
    else if (e.key === '-') zoom(1.25);
    else if (e.key === '0') home();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const png = async () => {
    track('export', { calculator: def.id });
    const el = Object.assign(document.createElement('canvas'), { width: 1600, height: Math.round((1600 * size.h) / size.w) });
    const c = el.getContext('2d')!;
    const k = 1600 / size.w;
    c.scale(k, k);
    paint(c, size.w, size.h, true);
    const blob = await new Promise<Blob | null>((ok) => el.toBlob(ok, 'image/png'));
    if (blob) (await import('./actions.ts')).download('graph.png', blob);
  };
  const share = () => {
    track('share', { calculator: def.id });
    const q = new URLSearchParams({ expr: curves.map((c) => c.text).join('\n'), mode, view: [box.x, box.y, box.w, box.h].map((v) => Number(v.toPrecision(8))).join(','), _theme: document.documentElement.dataset.theme! });
    const url = `${location.origin}${location.pathname}#${q}`;
    navigator.clipboard.writeText(url).then(() => setMessage(t('linkCopied')), () => setMessage(url));
  };
  // On a phone the keypad covers the bottom: the function in use moves above it
  useEffect(() => {
    if (padOpen && root.current!.contains(document.activeElement)) document.activeElement!.closest('.line')?.scrollIntoView({ block: 'nearest' });
  }, [padOpen, at, curves.length]);
  const name = (d: Drawn) => `y${drawn.indexOf(d) + 1}`;
  const value = trace !== null && drawn[at]?.f ? drawn[at]!.f!(trace) : null;
  const point = (p: Point) => `(${n(p.x)}; ${n(p.y)})`;
  const list = (rows: [string, string[]][]) => rows.filter(([, p]) => p.length).map(([who, p]) => <p key={who}><strong>{who}:</strong> {p.slice(0, 12).join(', ')}{p.length > 12 && ' …'}</p>);
  const rootRows = list(found.roots.map(([d, xs]) => [name(d), xs.map((x) => `x = ${n(x)}`)]));
  const crossRows = list(found.cross.map(([a, b, p]) => [`${name(a)}, ${name(b)}`, p.map(point)]));
  const turnRows = list(found.turns.map(([d, p]) => [name(d), p.map((x) => `${t(`graph.${x.kind}`)} ${point(x)}`)]));

  return (
    <div class="calc graph" ref={root} data-calc={def.id} data-category={def.category}>
      <div class="graph-stage">
        <canvas ref={canvas} class="graph-canvas" tabIndex={0} role="application" aria-label={`${t('graph.canvas')} ${t('graph.keys')}`} aria-describedby="graph-readout"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={(e) => pointers.current.delete(e.pointerId)} onPointerLeave={(e) => e.pointerType === 'mouse' && !pointers.current.size && setTrace(null)} onKeyDown={keys} />
        <div class="graph-zoom" role="group" aria-label={t('graph.view')}>
          <button type="button" class="icon-btn" data-act="zoom-in" aria-label={t('graph.in')} onClick={() => zoom(0.7)}>+</button>
          <button type="button" class="icon-btn" data-act="zoom-out" aria-label={t('graph.out')} onClick={() => zoom(1 / 0.7)}>−</button>
          <button type="button" class="icon-btn" data-act="home" aria-label={t('graph.home')} onClick={() => home()}><Icon name="reset" /></button>
        </div>
      </div>
      <p class="graph-readout" id="graph-readout" role="status">
        {trace === null ? t('graph.hint') : `${name(drawn[at]!)}: x = ${n(trace)}, y = ${value === null || Number.isNaN(value) ? t('graph.none') : n(value)}`}
      </p>
      <ol class="lines card" aria-label={t('graph.functions')}>
        {drawn.map(({ curve, error, color }, i) => (
          <li class="line" key={curve.id} data-line={i + 1} data-state={error ? 'error' : curve.text ? 'ok' : 'empty'}>
            <div class="line-row">
              <button type="button" class="curve-toggle" style={{ '--curve': color }} aria-pressed={!curve.hidden} aria-label={`y${i + 1} =, ${t('graph.show', { n: String(i + 1) })}`} onClick={() => set({ curves: curves.map((c, k) => (k === i ? { ...c, hidden: !c.hidden } : c)) })}><i />y<sub>{i + 1}</sub> =</button>
              <MathInput id={`curve-${i + 1}`} label={t('graph.function', { n: String(i + 1) })} value={curve.text} prefs={prefs} math={natural ? math : undefined} invalid={error && `curve-${i + 1}-err`} api={api(curve.id)} onText={(text) => edit(curve.id, text)} onFocus={() => (setActive(i), setPadOpen(true), (wanted.current = 0))} onMount={() => wanted.current === curve.id && api(curve.id).current!.focus()} onKey={onKey(i)} />
              <button type="button" class="icon-btn row-remove-line" aria-label={t('graph.remove', { n: String(i + 1) })} disabled={curves.length === 1 && !curve.text} onClick={() => remove(i)}><span aria-hidden="true">×</span></button>
            </div>
            {error && <p class={error === 'incomplete' ? 'field-hint' : 'field-error'} id={`curve-${i + 1}-err`}>{t(`err.${error}`)}</p>}
          </li>
        ))}
      </ol>
      <div class="notebook-bar">
        <button type="button" class="btn" data-act="add" disabled={curves.length >= MAX_CURVES} onClick={add}>{t('graph.add')}</button>
        <div class="tabs" role="group" aria-label={t('mode')}>
          {(['rad', 'deg'] as const).map((m) => <button key={m} type="button" class="tab" aria-pressed={mode === m} data-mode={m} onClick={() => (feedback(), set({ mode: m }))}>{t(`mode.${m}`)}</button>)}
        </div>
        <span class="steps-pair">
          <button type="button" class="icon-btn" data-act="undo" aria-label={t('undo')} disabled={!book.current.canUndo} onClick={() => step(true)}><Icon name="undo" /></button>
          <button type="button" class="icon-btn" data-act="redo" aria-label={t('redo')} disabled={!book.current.canRedo} onClick={() => step(false)}><Icon name="redo" /></button>
        </span>
      </div>
      {padOpen && (
        <Pad own={[['x', 'x', 'fn'], ['|x|', 'abs(', 'fn'], ['n!', '!', 'fn'], ['C', 'clear', 'fn']]} enter="↵" comma={prefs.format !== 'point'} t={t}
          onPress={(a) => (a === 'enter' ? enter(at) : api(curves[at]!.id).current!.press(a))} />
      )}
      <p class="result-message" role="status">{message}</p>
      <div class="calc-tools">
        <button type="button" class="btn btn-quiet" data-act="fit" onClick={fit}>{t('graph.fit')}</button>
        {!embed && <button type="button" class="btn btn-quiet" data-act="natural" aria-pressed={natural} onClick={() => switchNatural(!natural)}>{t(natural ? 'plainEntry' : 'naturalEntry')}</button>}
        {!embed && <button type="button" class="btn btn-quiet" data-act="share" onClick={share}><Icon name="share" />{t('share')}</button>}
        <button type="button" class="btn btn-quiet" data-act="image" onClick={png}><Icon name="image" />{t('image')}</button>
        <button type="button" class="btn btn-quiet" data-act="clear-all" onClick={clear}>{t('graph.clear')}</button>
      </div>
      <section class="card graph-points">
        <h2>{t('graph.points')}</h2>
        <p class="field-hint">{t('graph.range', { from: n(x0), to: n(x1) })}</p>
        <h3>{t('graph.roots')}</h3>{rootRows.length ? rootRows : <p>{t('graph.nothing')}</p>}
        <h3>{t('graph.turns')}</h3>{turnRows.length ? turnRows : <p>{t('graph.nothing')}</p>}
        {visible.length > 1 && <><h3>{t('graph.cross')}</h3>{crossRows.length ? crossRows : <p>{t('graph.nothing')}</p>}</>}
      </section>
      <Values drawn={visible} name={name} n={n} prefs={prefs} t={t} />
    </div>
  );
}

function Values({ drawn, name, n, prefs, t }: { drawn: Drawn[]; name: (d: Drawn) => string; n: (v: number) => string; prefs: Prefs; t: T }) {
  const [from, setFrom] = useState('-5');
  const [by, setBy] = useState('1');
  const [a, b] = [parseNumber(from, prefs.format), parseNumber(by, prefs.format)];
  const good = !!a && !!b && !b.isZero() && a.abs().lt(1e12) && b.abs().lt(1e12);
  // Decimal steps: 0.1 three times is 0.3, not 0.30000000000000004
  const xs = good ? Array.from({ length: 11 }, (_, i) => a.plus(b.times(i)).toNumber()) : [];
  const field = (id: string, value: string, set: (v: string) => void, bad: boolean) => (
    <div class="field" data-kind="number" data-invalid={bad ? '' : undefined}>
      <label class="field-label" for={`table-${id}`}>{t(`graph.${id}`)}</label>
      <div class="field-box"><input id={`table-${id}`} class="field-input" type="text" inputMode="decimal" autocomplete="off" aria-invalid={bad || undefined} value={value} onInput={(e) => set(e.currentTarget.value)} /></div>
      {bad && <p class="field-error" role="alert">{t('err.number', { example: toInputText(D('0.5'), prefs.format) })}</p>}
    </div>
  );
  return (
    <section class="card graph-values">
      <h2>{t('graph.table')}</h2>
      <div class="fields">{field('from', from, setFrom, !a)}{field('step', by, setBy, !b || b.isZero())}</div>
      {!!xs.length && !!drawn.length && (
        <div class="table-wrap" tabIndex={0} role="group" aria-label={t('graph.table')}>
          <table>
            <thead><tr><th scope="col">x</th>{drawn.map((d) => <th scope="col" key={d.curve.id}>{name(d)}</th>)}</tr></thead>
            <tbody>{xs.map((x) => <tr key={x}><th scope="row">{n(x)}</th>{drawn.map((d) => { const y = d.f!(x); return <td key={d.curve.id}>{Number.isFinite(y) ? n(y) : t('graph.none')}</td>; })}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
