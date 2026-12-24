import { CalcError, D, defineCalc, type Decimal } from '../core/index.ts';

export interface ExponentInput {
  mode: 'power' | 'root' | 'log';
  base: Decimal;
  exp: Decimal;
  x: Decimal;
  degree: Decimal;
  arg: Decimal;
  logBase: Decimal;
}

/** Drops the last-digit noise of a 40 digit result, so that log2 8 reads 3. */
const clean = (v: Decimal) => v.toSignificantDigits(30);

export default defineCalc<ExponentInput>({
  id: 'exponent',
  category: 'math',
  modes: ['power', 'root', 'log'],
  fields: [
    { id: 'base', kind: 'number', default: '2', modes: ['power'] },
    { id: 'exp', kind: 'number', default: '10', min: '-100000', max: '100000', modes: ['power'] },
    { id: 'x', kind: 'number', default: '27', modes: ['root'] },
    { id: 'degree', kind: 'number', default: '3', integer: true, min: '1', max: '1000', modes: ['root'] },
    { id: 'arg', kind: 'number', default: '1000', above: '0', modes: ['log'] },
    { id: 'logBase', kind: 'number', default: '10', above: '0', modes: ['log'] },
  ],
  compute(i) {
    switch (i.mode) {
      case 'power': {
        if (i.base.isZero()) {
          if (i.exp.isZero()) throw new CalcError('undefined', 'exp');
          if (i.exp.isNegative()) throw new CalcError('divzero', 'base');
        }
        if (i.base.lt(0) && !i.exp.isInteger()) throw new CalcError('undefined', 'exp');
        const result = i.base.pow(i.exp);
        // Larger than 10^100000 is not a number anyone can use
        if (!result.isFinite() || result.e > 100000) throw new CalcError('overflow', 'exp');
        const base = i.base.lt(0) ? '({base})' : '{base}';
        const negative = i.exp.lt(0);
        return {
          main: { key: 'result', kind: 'number', v: result },
          caption: 'power',
          steps: [
            negative
              ? { key: 'negative', expr: `${base}^({exp}) = 1 ÷ ${base}^{positive} = {result}`, vars: { positive: { kind: 'number', v: i.exp.neg() } } }
              : { key: i.exp.isInteger() ? 'power' : 'fractional', expr: `${base}^{exp} = {result}` },
          ],
        };
      }
      case 'root': {
        const negative = i.x.lt(0);
        if (negative && i.degree.mod(2).isZero()) throw new CalcError('undefined', 'x');
        const size = i.x.abs();
        let root = size.pow(D(1).div(i.degree));
        const rounded = clean(root);
        if (rounded.pow(i.degree).eq(size)) root = rounded;
        return {
          main: { key: 'result', kind: 'number', v: negative ? root.neg() : root },
          caption: 'root',
          steps: [{ key: negative ? 'oddRoot' : 'root', expr: negative ? '−(|{x}|^(1 ÷ {degree})) = {result}' : '{x}^(1 ÷ {degree}) = {result}' }],
        };
      }
      case 'log': {
        if (i.logBase.eq(1)) throw new CalcError('baseOne', 'logBase');
        const top = i.arg.ln();
        const bottom = i.logBase.ln();
        return {
          main: { key: 'result', kind: 'number', v: clean(top.div(bottom)) },
          caption: 'log',
          more: [
            { key: 'ln', kind: 'number', v: top },
            { key: 'log10', kind: 'number', v: clean(top.div(D(10).ln())) },
          ],
          steps: [{ key: 'log', expr: 'ln {arg} ÷ ln {logBase} = {result}' }],
        };
      }
    }
  },
});
