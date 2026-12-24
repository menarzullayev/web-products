import { CalcError, defineCalc, type Decimal } from '../core/index.ts';

export interface PercentageInput {
  mode: 'of' | 'is' | 'whole' | 'change' | 'adjust';
  pct: Decimal;
  num: Decimal;
  part: Decimal;
  whole: Decimal;
  from: Decimal;
  to: Decimal;
}

export default defineCalc<PercentageInput>({
  id: 'percentage',
  category: 'math',
  modes: ['of', 'is', 'whole', 'change', 'adjust'],
  sentences: ['of', 'is', 'whole', 'change'],
  solve: (mode) => ({ of: ['num', 'pct'], is: ['part', 'whole'], whole: ['part', 'pct'], change: ['to', 'from'], adjust: ['num', 'pct'] })[mode] ?? [],
  fields: [
    { id: 'pct', kind: 'number', default: '15', suffix: '%', modes: ['of', 'whole', 'adjust'] },
    { id: 'num', kind: 'number', default: '240', modes: ['of', 'adjust'] },
    { id: 'part', kind: 'number', default: '36', modes: ['is', 'whole'] },
    { id: 'whole', kind: 'number', default: '240', modes: ['is'] },
    { id: 'from', kind: 'number', default: '80', modes: ['change'] },
    { id: 'to', kind: 'number', default: '100', modes: ['change'] },
  ],
  compute(i) {
    switch (i.mode) {
      case 'of': {
        const result = i.num.times(i.pct).div(100);
        return {
          main: { key: 'result', kind: 'number', v: result },
          caption: 'of',
          steps: [{ key: 'of', expr: '{num} × {pct.n} ÷ 100 = {result}' }],
        };
      }
      case 'is': {
        if (i.whole.isZero()) throw new CalcError('divzero', 'whole');
        const result = i.part.div(i.whole).times(100);
        return {
          main: { key: 'result', kind: 'percent', v: result },
          caption: 'is',
          steps: [{ key: 'is', expr: '{part} ÷ {whole} × 100 = {result}' }],
        };
      }
      case 'whole': {
        if (i.pct.isZero()) throw new CalcError('divzero', 'pct');
        return {
          main: { key: 'result', kind: 'number', v: i.part.times(100).div(i.pct) },
          caption: 'whole',
          steps: [{ key: 'whole', expr: '{part} ÷ {pct.n} × 100 = {result}' }],
        };
      }
      case 'change': {
        // There is no percentage that turns zero into something else
        if (i.from.isZero()) throw new CalcError('fromZero', 'from');
        const diff = i.to.minus(i.from);
        const result = diff.div(i.from.abs()).times(100);
        return {
          main: { key: 'result', kind: 'percent', v: result, signed: true },
          caption: 'change',
          more: [{ key: 'diff', kind: 'number', v: diff, signed: true }],
          steps: [
            { key: 'diff', expr: '{to} − {from} = {diff}' },
            { key: 'change', expr: i.from.isNegative() ? '{diff} ÷ |{from}| × 100 = {result}' : '{diff} ÷ {from} × 100 = {result}' },
          ],
          notes: i.from.isNegative() ? ['negativeBase'] : [],
        };
      }
      case 'adjust': {
        const part = i.num.times(i.pct).div(100);
        return {
          main: { key: 'up', kind: 'number', v: i.num.plus(part) },
          caption: 'adjust',
          more: [
            { key: 'down', kind: 'number', v: i.num.minus(part) },
            { key: 'part', kind: 'number', v: part },
          ],
          steps: [
            { key: 'of', expr: '{num} × {pct.n} ÷ 100 = {part}' },
            { key: 'up', expr: '{num} + {part} = {up}' },
            { key: 'down', expr: '{num} − {part} = {down}' },
          ],
        };
      }
    }
  },
});
