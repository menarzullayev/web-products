import { CalcError, D, defineCalc, type Decimal, type Out, type Result, type Step, type Val } from '../core/index.ts';

export interface FractionInput {
  mode: 'calc' | 'simplify' | 'decimal';
  n1: Decimal;
  d1: Decimal;
  op: 'add' | 'sub' | 'mul' | 'div';
  n2: Decimal;
  d2: Decimal;
  n: Decimal;
  d: Decimal;
  value: Decimal;
}

const abs = (a: bigint) => (a < 0n ? -a : a);
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : abs(a));
const big = (v: Decimal) => BigInt(v.toFixed(0));
const int = (a: bigint) => String(a).replace('-', '−');
const frac = (n: bigint, d: bigint) => `${int(n)}/${int(d)}`;
const raw = (v: string): Val => ({ kind: 'raw', v });

/** Lowest terms with the sign in the numerator, plus the last step of the working. */
function finish(n: bigint, d: bigint): Result & { steps: Step[] } {
  const g = gcd(n, d) * (d < 0n ? -1n : 1n);
  const num = n / g;
  const den = d / g;
  const text = den === 1n ? int(num) : frac(num, den);
  const more: Out[] = [];
  if (den !== 1n && abs(num) > den) more.push({ key: 'mixed', kind: 'raw', v: `${int(num / den)} ${int(abs(num) % den)}/${int(den)}` });
  more.push({ key: 'decimal', kind: 'number', v: D(String(num)).div(String(den)) });
  return {
    main: { key: 'result', kind: 'raw', v: text },
    more,
    steps: [{ key: abs(g) === 1n ? 'lowest' : 'gcd', expr: frac(n, d) === text ? undefined : '{unreduced} = {result}', vars: { unreduced: raw(frac(n, d)), num: raw(int(abs(n))), den: raw(int(abs(d))), gcd: raw(int(abs(g))) } }],
  };
}

const limit = { min: '-1000000000000000', max: '1000000000000000' };
const whole = (id: string, def: string, mode: string) => ({ id, kind: 'number' as const, default: def, integer: true, modes: [mode], ...limit });

export default defineCalc<FractionInput>({
  id: 'fraction',
  category: 'math',
  modes: ['calc', 'simplify', 'decimal'],
  fields: [
    whole('n1', '3', 'calc'),
    whole('d1', '4', 'calc'),
    { id: 'op', kind: 'select', options: ['add', 'sub', 'mul', 'div'], default: 'add', modes: ['calc'] },
    whole('n2', '2', 'calc'),
    whole('d2', '3', 'calc'),
    whole('n', '42', 'simplify'),
    whole('d', '56', 'simplify'),
    { id: 'value', kind: 'number', default: '0.375', modes: ['decimal'], ...limit },
  ],
  compute(i) {
    if (i.mode === 'simplify') {
      if (i.d.isZero()) throw new CalcError('divzero', 'd');
      return { ...finish(big(i.n), big(i.d)), caption: 'simplify' };
    }
    if (i.mode === 'decimal') {
      const places = i.value.decimalPlaces();
      if (places > 15) throw new CalcError('places', 'value');
      const den = 10n ** BigInt(places);
      const num = big(i.value.times(String(den)));
      const r = finish(num, den);
      return { ...r, more: r.more!.filter((o) => o.key === 'mixed'), caption: 'decimal', steps: [{ key: 'places', expr: '{value} = {unreduced}', vars: { unreduced: raw(frac(num, den)) } }, ...r.steps] };
    }
    if (i.d1.isZero()) throw new CalcError('divzero', 'd1');
    if (i.d2.isZero()) throw new CalcError('divzero', 'd2');
    const [a, b, c, d] = [big(i.n1), big(i.d1), big(i.n2), big(i.d2)];
    const first = raw(frac(a, b));
    const second = raw(frac(c, d));
    let num: bigint;
    let den: bigint;
    let steps: Step[];
    if (i.op === 'add' || i.op === 'sub') {
      den = abs((b / gcd(b, d)) * d);
      const x = a * (den / b);
      const y = c * (den / d);
      num = i.op === 'add' ? x + y : x - y;
      const vars = { first, second, x: raw(frac(x, den)), y: raw(frac(y, den)), unreduced: raw(frac(num, den)) };
      steps = [
        { key: 'common', expr: '{first} = {x}', vars },
        { expr: '{second} = {y}', vars },
        { key: i.op, expr: `{x} ${i.op === 'add' ? '+' : '−'} ${y < 0n ? '({y})' : '{y}'} = {unreduced}`, vars },
      ];
    } else {
      if (i.op === 'div' && c === 0n) throw new CalcError('divzero', 'n2');
      const [e, f] = i.op === 'div' ? [d, c] : [c, d];
      num = a * e;
      den = b * f;
      const vars = { first, second, factor: raw(frac(e, f)), unreduced: raw(frac(num, den)) };
      steps = i.op === 'div' ? [{ key: 'flip', expr: '{first} ÷ {second} = {first} × {factor}', vars }] : [];
      steps.push({ key: 'mul', expr: '{first} × {factor} = {unreduced}', vars });
    }
    const r = finish(num, den);
    return { ...r, caption: i.op, steps: [...steps, ...r.steps] };
  },
});
