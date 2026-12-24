import { CalcError, D, defineCalc, type Decimal } from '../core/index.ts';

export interface RatioInput {
  mode: 'solve' | 'simplify' | 'split';
  a: Decimal;
  b: Decimal;
  c: Decimal;
  amount: Decimal;
}

const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);
const limit = { min: '0', max: '1000000000000000' };

export default defineCalc<RatioInput>({
  id: 'ratio',
  category: 'math',
  modes: ['solve', 'simplify', 'split'],
  fields: [
    { id: 'a', kind: 'number', default: '3', ...limit },
    { id: 'b', kind: 'number', default: '4', ...limit },
    { id: 'c', kind: 'number', default: '15', modes: ['solve'], ...limit },
    { id: 'amount', kind: 'number', default: '350', modes: ['split'], ...limit },
  ],
  compute(i) {
    switch (i.mode) {
      case 'solve': {
        if (i.a.isZero()) throw new CalcError('zeroFirst', 'a');
        return {
          main: { key: 'x', kind: 'number', v: i.b.times(i.c).div(i.a) },
          caption: 'solve',
          steps: [{ key: 'solve', expr: '{b} × {c} ÷ {a} = {x}' }],
        };
      }
      case 'simplify': {
        if (i.a.isZero() && i.b.isZero()) throw new CalcError('bothZero', 'a');
        const places = Math.max(i.a.decimalPlaces(), i.b.decimalPlaces());
        if (places > 15) throw new CalcError('places', i.a.decimalPlaces() > 15 ? 'a' : 'b');
        const scale = D(10).pow(places);
        const x = BigInt(i.a.times(scale).toFixed(0));
        const y = BigInt(i.b.times(scale).toFixed(0));
        const g = gcd(x, y);
        const pair = (p: bigint, q: bigint) => ({ kind: 'raw' as const, v: `${p} : ${q}` });
        const vars = { whole: pair(x, y), gcd: { kind: 'raw' as const, v: String(g) } };
        return {
          main: { key: 'result', ...pair(x / g, y / g) },
          caption: 'simplify',
          more: i.b.isZero() ? [] : [{ key: 'quotient', kind: 'number', v: i.a.div(i.b) }],
          steps: [
            ...(places ? [{ key: 'scale', expr: '{a} : {b} = {whole}', vars }] : []),
            { key: g === 1n ? 'lowest' : 'gcd', expr: '{whole} = {result}', vars },
          ],
        };
      }
      case 'split': {
        const parts = i.a.plus(i.b);
        if (parts.isZero()) throw new CalcError('bothZero', 'a');
        const first = i.amount.times(i.a).div(parts);
        return {
          main: { key: 'first', kind: 'number', v: first },
          caption: 'split',
          more: [{ key: 'second', kind: 'number', v: i.amount.minus(first) }],
          steps: [
            { key: 'first', expr: '{amount} × {a} ÷ ({a} + {b}) = {first}' },
            { key: 'second', expr: '{amount} − {first} = {second}' },
          ],
        };
      }
    }
  },
});
