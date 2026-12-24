import { parse, type Ast } from './expr.ts';

/** Graphs use ordinary floating-point numbers: thousands of points per frame, and a pixel is far coarser than their error. */
export type Fn = (x: number) => number;
export type Angle = 'deg' | 'rad';
export interface Point { x: number; y: number }

const NAMES = ['x', 'π', 'pi', 'e'];
const finite = (v: number) => (Number.isFinite(v) ? v : NaN);

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Text such as "y = x^2−1" → a function of x. Throws CalcError for text that cannot be read. Undefined values are NaN. */
export function compile(text: string, angle: Angle): Fn {
  const k = angle === 'deg' ? Math.PI / 180 : 1;
  /** Quarter turns are exact, so sin(180°) is 0 and tan(90°) is undefined. */
  const quarter = (v: number) => (angle === 'deg' ? v / 90 : v / (Math.PI / 2));
  const exact = (name: 'sin' | 'cos' | 'tan', v: number) => {
    const q = quarter(v);
    const n = Math.round(q);
    if (Math.abs(q - n) > 1e-15 * Math.max(1, Math.abs(q)) || Math.abs(n) > 1e9) return Math[name](v * k);
    const m = ((n % 4) + 4) % 4;
    if (name === 'sin') return [0, 1, 0, -1][m]!;
    if (name === 'cos') return [1, 0, -1, 0][m]!;
    return m % 2 ? NaN : 0;
  };
  const calls: Record<string, Fn> = {
    '': (v) => v,
    sin: (v) => exact('sin', v), cos: (v) => exact('cos', v), tan: (v) => exact('tan', v),
    asin: (v) => Math.asin(v) / k, acos: (v) => Math.acos(v) / k, atan: (v) => Math.atan(v) / k,
    ln: Math.log, log: Math.log10, abs: Math.abs, sqrt: Math.sqrt, '√': Math.sqrt, cbrt: Math.cbrt, '∛': Math.cbrt,
  };
  const build = (n: Ast): Fn => {
    switch (n.t) {
      case 'num': {
        const v = Number(n.v);
        return () => v;
      }
      case 'name': {
        if (n.v === 'x') return (x) => x;
        const v = n.v === 'e' ? Math.E : Math.PI;
        return () => v;
      }
      case 'neg': {
        const a = build(n.a);
        return (x) => -a(x);
      }
      case 'post': {
        const a = build(n.a);
        return n.op === '%' ? (x) => a(x) / 100 : (x) => factorial(a(x));
      }
      case 'call': {
        const a = build(n.a);
        const f = calls[n.f]!;
        return (x) => finite(f(a(x)));
      }
      case 'bin': {
        const a = build(n.a);
        const b = build(n.b);
        if (n.op === '×') return (x) => a(x) * b(x);
        if (n.op === '÷') return (x) => finite(a(x) / b(x));
        if (n.op === '^') return (x) => {
          const [p, q] = [a(x), b(x)];
          return p === 0 && q === 0 ? NaN : finite(p ** q);
        };
        const sign = n.op === '−' ? -1 : 1;
        if (n.share) return (x) => a(x) * (1 + sign * b(x));
        return (x) => a(x) + sign * b(x);
      }
    }
  };
  return build(parse(text.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, ''), NAMES, true));
}

/** Halves [a, b] towards the larger step. A jump keeps its size however short the interval; a steep but connected curve does not. */
function jumpAt(f: Fn, a: number, b: number): [Point, Point] | null {
  let [l, r]: [Point, Point] = [{ x: a, y: f(a) }, { x: b, y: f(b) }];
  const size = Math.abs(r.y - l.y);
  for (let i = 0; i < 48; i++) {
    const x = (l.x + r.x) / 2;
    if (x <= l.x || x >= r.x) break;
    const m = { x, y: f(x) };
    if (Number.isNaN(m.y)) return [l, r];
    if (Math.abs(m.y - l.y) > Math.abs(r.y - m.y)) r = m;
    else l = m;
  }
  return Math.abs(r.y - l.y) > size / 4 ? [l, r] : null;
}
/** The last defined point between a defined and an undefined place, so √x really starts at 0. */
function edge(f: Fn, inside: number, outside: number): Point {
  for (let i = 0; i < 48; i++) {
    const m = (inside + outside) / 2;
    if (m === inside || m === outside) break;
    if (Number.isNaN(f(m))) outside = m;
    else inside = m;
  }
  return { x: inside, y: f(inside) };
}

/** Connected pieces of the curve between x0 and x1. `tall` is the visible height: larger steps are tested for a jump. */
export function sample(f: Fn, x0: number, x1: number, tall: number, count = 1500): Point[][] {
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const cut = () => {
    if (piece.length > 1) pieces.push(piece);
    piece = [];
  };
  let before: Point | null = null;
  for (let i = 0; i <= count; i++) {
    const x = x0 + ((x1 - x0) * i) / count;
    const p = { x, y: f(x) };
    const [here, there] = [!Number.isNaN(p.y), !!before && !Number.isNaN(before.y)];
    if (here && there) {
      const gap = Math.abs(p.y - before!.y) > tall / 40 ? jumpAt(f, before!.x, x) : null;
      if (gap) {
        piece.push(gap[0]);
        cut();
        piece.push(gap[1]);
      }
      piece.push(p);
    } else if (here) {
      if (before) piece.push(edge(f, x, before.x));
      piece.push(p);
    } else if (there) {
      piece.push(edge(f, before!.x, x));
      cut();
    }
    before = p;
  }
  cut();
  return pieces;
}

/** The shorter of two numbers when it is just as good: 1.4999999997 → 1.5 */
const tidy = (x: number, good: (v: number) => boolean) => {
  for (let d = 0; d < 12; d++) {
    const v = Number(x.toFixed(d));
    if (Math.abs(v - x) < 1e-6 * Math.max(1, Math.abs(x)) && good(v)) return v === 0 ? 0 : v;
  }
  return x;
};
const STEPS = 2400;
export const MAX_POINTS = 50;

export function roots(f: Fn, x0: number, x1: number): number[] {
  const found: number[] = [];
  const width = (x1 - x0) / STEPS;
  let scale = 0;
  const ys = Array.from({ length: STEPS + 1 }, (_, i) => {
    const y = f(x0 + width * i);
    if (Math.abs(y) < 1e6) scale = Math.max(scale, Math.abs(y));
    return y;
  });
  const small = 1e-10 * Math.max(scale, 1e-6);
  // A function that is 0 over a whole stretch has no separate roots
  if (ys.filter((y) => Math.abs(y) < small / 100).length > STEPS / 20) return [];
  const add = (x: number) => {
    const v = tidy(x, (c) => Math.abs(f(c)) <= Math.max(Math.abs(f(x)), small));
    if (v >= x0 && v <= x1 && !found.some((r) => Math.abs(r - v) < width / 2)) found.push(v);
  };
  for (let i = 0; i <= STEPS && found.length < MAX_POINTS; i++) {
    const x = x0 + width * i;
    const y = ys[i]!;
    if (y === 0) add(x);
    else if (i && ys[i - 1]! * y < 0) {
      let [a, b] = [x - width, x];
      const sign = Math.sign(ys[i - 1]!);
      for (let n = 0; n < 80; n++) {
        const m = (a + b) / 2;
        if (Math.sign(f(m)) === sign) a = m;
        else b = m;
      }
      // At a jump such as 1/x the sign changes, but the value does not come near 0
      if (Math.min(Math.abs(f(a)), Math.abs(f(b))) < Math.max(small, 1e-6 * Math.min(Math.abs(ys[i - 1]!), Math.abs(y)) + 1e-9)) add((a + b) / 2);
    }
  }
  // Places where the curve only touches the axis
  for (const p of extrema(f, x0, x1)) if (Math.abs(p.y) < small) add(p.x);
  return found.sort((a, b) => a - b);
}

export function extrema(f: Fn, x0: number, x1: number): (Point & { kind: 'min' | 'max' })[] {
  const found: (Point & { kind: 'min' | 'max' })[] = [];
  const width = (x1 - x0) / STEPS;
  const at = (i: number) => f(x0 + width * i);
  let [a, b] = [at(-1), at(0)];
  for (let i = 0; i <= STEPS && found.length < MAX_POINTS; i++) {
    const c = at(i + 1);
    const kind = b > a && b >= c ? 'max' : b < a && b <= c ? 'min' : null;
    if (kind) {
      const s = kind === 'max' ? 1 : -1;
      let [l, r] = [x0 + width * (i - 1), x0 + width * (i + 1)];
      for (let n = 0; n < 100; n++) {
        const [m1, m2] = [l + (r - l) / 3, r - (r - l) / 3];
        if (s * f(m1) < s * f(m2)) l = m1;
        else r = m2;
      }
      const top = (l + r) / 2;
      const near = Math.abs(f(top) - b);
      // The top of a curve is close to its neighbours; the end of a branch at an asymptote or a step is not
      const smooth = !jumpAt(f, x0 + width * (i - 1), x0 + width * i) && !jumpAt(f, x0 + width * i, x0 + width * (i + 1));
      if (Number.isFinite(f(top)) && smooth && near <= Math.max(Math.abs(b - a), Math.abs(b - c)) * 2) {
        const error = 1e-12 * Math.max(1, Math.abs(f(top)));
        const x = tidy(top, (v) => s * f(v) >= s * f(top) - error);
        if (x >= x0 && x <= x1) found.push({ x, y: tidy(f(x), (v) => Math.abs(v - f(x)) <= error), kind });
      }
    }
    [a, b] = [b, c];
  }
  return found;
}

export const intersections = (f: Fn, g: Fn, x0: number, x1: number): Point[] =>
  roots((x) => f(x) - g(x), x0, x1).map((x) => ({ x, y: tidy(f(x), (v) => Math.abs(v - f(x)) <= 1e-9 * Math.max(1, Math.abs(f(x)))) }));

/** Round distances (1, 2 or 5 times a power of ten) for grid lines, about `count` of them. */
export function ticks(from: number, to: number, count: number): number[] {
  const raw = (to - from) / Math.max(count, 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((m) => m * power >= raw)! * power;
  const out: number[] = [];
  for (let i = Math.ceil(from / step); i * step <= to; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}
