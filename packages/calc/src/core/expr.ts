import { D, type Decimal } from './decimal.ts';
import { CalcError } from './types.ts';

/** Arithmetic typed on a keypad, parsed by recursive descent. Nothing is ever executed as code. */
export interface EvalOptions {
  /** Told about every `a + b%`: the part of `a` that is added or taken off. */
  onPercent?: (amount: Decimal, base: Decimal, minus: boolean) => void;
  angle: 'deg' | 'rad';
  /** Values of names such as `ans`. */
  vars?: Record<string, Decimal>;
  /** Only the scientific calculator has them, so other pages do not load trigonometry. */
  functions?: { constants: Record<string, Decimal>; apply: (name: string, x: Decimal, angle: 'deg' | 'rad') => Decimal };
}

export const MAX_LENGTH = 500;
const MAX_DEPTH = 100;
/** Results beyond 10^±9999 are an overflow (or zero). */
const MAX_EXP = 9999;
const TOKEN = /\s*(\d+(?:\.\d*)?|\.\d+|asin|acos|atan|sin|cos|tan|ln|log|abs|sqrt|cbrt|ans|pi|[exπ√∛□+\-−×*÷/^!%()])/y;
const NAMES = ['π', 'pi', 'e', 'ans', 'x', '□'];
const FUNCTIONS = ['asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'ln', 'log', 'abs', 'sqrt', '√', 'cbrt', '∛'];

export const fail = (key: string): never => {
  throw new CalcError(key);
};
const bounded = (v: Decimal) => {
  if (!v.isFinite() || v.e > MAX_EXP) return fail('overflow');
  return v.e < -MAX_EXP ? D(0) : v;
};
/** A sum that is only rounding noise next to its terms is zero, so 1÷3×3−1 is 0. */
const add = (a: Decimal, b: Decimal) => {
  const r = a.plus(b);
  return r.abs().lt(a.abs().times('1e-37')) ? D(0) : bounded(r);
};

function power(b: Decimal, x: Decimal): Decimal {
  if (b.isZero()) {
    if (x.isZero()) fail('undefined');
    return x.isNegative() ? fail('divzero') : D(0);
  }
  if (b.isNegative() && !x.isInteger()) fail('undefined');
  if (b.abs().eq(1)) return b.isNegative() && !x.mod(2).isZero() ? D(-1) : D(1);
  // The size is estimated first, so a huge power is refused before any work is done
  if (x.abs().gt('1e15')) fail('overflow');
  const [mantissa = '1'] = b.abs().toExponential().split('e');
  const size = x.toNumber() * (b.e + Math.log10(Number(mantissa)));
  if (size > MAX_EXP) fail('overflow');
  return size < -MAX_EXP ? D(0) : bounded(b.pow(x));
}

function factorial(n: Decimal): Decimal {
  if (!n.isInteger() || n.lt(0) || n.gt(170)) fail('factorial');
  let r = D(1);
  for (let i = 2; i <= n.toNumber(); i++) r = r.times(i);
  return r;
}

function tokenize(text: string): string[] {
  const s = text.trimEnd();
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const from = TOKEN.lastIndex;
    const m = TOKEN.exec(s);
    // A lone point at the end is the start of a number
    if (!m) return fail(s.slice(from).trim() === '.' ? 'incomplete' : 'syntax');
    tokens.push(m[1]!);
  }
  return tokens;
}

const isNumber = (t: string | undefined) => t !== undefined && /^[\d.]/.test(t);

/** What was typed, as a tree. The whole text is parsed before anything is computed, so an unfinished expression is reported as such. */
export type Ast =
  | { t: 'num' | 'name'; v: string }
  | { t: 'neg'; a: Ast }
  /** `share`: b is a percentage of a, as in 50+10%. `implicit`: no sign was typed, as in 2π. */
  | { t: 'bin'; op: '+' | '−' | '×' | '÷' | '^'; a: Ast; b: Ast; share?: boolean; implicit?: boolean }
  | { t: 'post'; op: '!' | '%'; a: Ast }
  /** `f` is empty for plain brackets. */
  | { t: 'call'; f: string; a: Ast };

/** `names`: the constants and variables that exist here; `functions`: whether sin, √ and so on do. */
export function parse(text: string, names: readonly string[] = [], functions = false): Ast {
  if (text.length > MAX_LENGTH) fail('syntax');
  const tokens = tokenize(text);
  let at = 0;
  let depth = 0;
  const take = (...wanted: string[]) => (wanted.includes(tokens[at]!) ? tokens[at++] : undefined);

  function sum(): Ast {
    let a = term();
    for (let op; (op = take('+', '-', '−')); ) {
      const b = term();
      a = { t: 'bin', op: op === '+' ? '+' : '−', a, b, share: b.t === 'post' && b.op === '%' };
    }
    return a;
  }

  function term(): Ast {
    let a = unary();
    for (;;) {
      const op = take('×', '*', '÷', '/');
      const next = tokens[at];
      // 2(3+4), 2π, (1+2)(3); two numbers side by side are a mistake
      const implicit =
        !op && next !== undefined && (next === '(' || NAMES.includes(next) || FUNCTIONS.includes(next) || (isNumber(next) && !isNumber(tokens[at - 1])));
      if (!op && !implicit) return a;
      a = { t: 'bin', op: op === '÷' || op === '/' ? '÷' : '×', a, b: unary(), implicit };
    }
  }

  // Every recursion passes through here, so this is the one place that limits nesting
  function unary(): Ast {
    if (++depth > MAX_DEPTH) fail('syntax');
    const sign = take('+', '-', '−');
    let r: Ast;
    if (sign) {
      const a = unary();
      // +10% is not a percentage of what stands before it
      r = sign === '+' ? (a.t === 'post' ? { t: 'call', f: '', a } : a) : { t: 'neg', a };
    } else {
      r = primary();
      for (let op; (op = take('!', '%')); ) r = { t: 'post', op: op as '!' | '%', a: r };
      if (take('^')) r = { t: 'bin', op: '^', a: r, b: unary() };
    }
    depth--;
    return r;
  }

  function primary(): Ast {
    const t = tokens[at++];
    if (t === undefined) return fail('incomplete');
    if (isNumber(t)) return { t: 'num', v: t };
    if (names.includes(t)) return { t: 'name', v: t };
    // A gap of natural entry that is still empty
    if (t === '□') return fail('incomplete');
    if (t !== '(') {
      if (!functions || !FUNCTIONS.includes(t)) return fail('syntax');
      if (!take('(')) fail(at < tokens.length ? 'syntax' : 'incomplete');
    }
    const a = sum();
    // Closing brackets may be left out at the end
    if (!take(')') && at < tokens.length) fail('syntax');
    return { t: 'call', f: t === '(' ? '' : t, a };
  }

  const root = sum();
  if (at < tokens.length) fail('syntax');
  return root;
}

export function evaluate(text: string, o: EvalOptions): Decimal {
  const names = { ...o.functions?.constants, ...o.vars };
  const value = (n: Ast): Decimal => {
    switch (n.t) {
      case 'num':
        return bounded(D(n.v));
      case 'name':
        return names[n.v]!;
      case 'neg':
        return value(n.a).neg();
      case 'post':
        return n.op === '%' ? bounded(value(n.a).div(100)) : factorial(value(n.a));
      case 'call':
        return n.f ? bounded(o.functions!.apply(n.f, value(n.a), o.angle)) : value(n.a);
      case 'bin': {
        const x = value(n.a);
        let y = value(n.b);
        if (n.op === '×') return bounded(x.times(y));
        if (n.op === '÷') return y.isZero() ? fail('divzero') : bounded(x.div(y));
        if (n.op === '^') return power(x, y);
        // 50+10% adds ten percent of 50
        if (n.share) {
          y = bounded(x.times(y));
          o.onPercent?.(y, x, n.op === '−');
        }
        return add(x, n.op === '−' ? y.neg() : y);
      }
    }
  };
  return value(parse(text, Object.keys(names), !!o.functions)).toSignificantDigits(40);
}
