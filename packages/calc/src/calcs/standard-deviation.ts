import { CalcError, D, defineCalc, type Decimal, type Out } from '../core/index.ts';

export interface StandardDeviationInput {
  mode: 'sample' | 'population';
  values: Decimal[];
}

export default defineCalc<StandardDeviationInput>({
  id: 'standard-deviation',
  category: 'math',
  modes: ['sample', 'population'],
  fields: [{ id: 'values', kind: 'list', default: '2 4 4 4 5 5 7 9', wide: true }],
  compute({ mode, values }) {
    const sample = mode === 'sample';
    const n = values.length;
    if (sample && n < 2) throw new CalcError('fewItems', 'values');
    const sum = values.reduce((t, x) => t.plus(x), D(0));
    const mean = sum.div(n);
    const ss = values.reduce((t, x) => t.plus(x.minus(mean).pow(2)), D(0));
    const variance = ss.div(sample ? n - 1 : n);
    const sd = variance.sqrt();
    const se: Out[] = sample ? [{ key: 'se', kind: 'number', v: sd.div(D(n).sqrt()) }] : [];
    return {
      main: { key: 'sd', kind: 'number', v: sd },
      caption: mode,
      more: [
        { key: 'variance', kind: 'number', v: variance },
        { key: 'mean', kind: 'number', v: mean },
        { key: 'ss', kind: 'number', v: ss },
        { key: 'count', kind: 'integer', v: D(n) },
        ...se,
      ],
      steps: [
        { key: 'mean', expr: '{sum} ÷ {count} = {mean}', vars: { sum: { kind: 'number', v: sum } } },
        { key: 'squares', expr: 'Σ(x − {mean})² = {ss}' },
        { key: mode, expr: sample ? '{ss} ÷ ({count} − 1) = {variance}' : '{ss} ÷ {count} = {variance}' },
        { key: 'root', expr: '√{variance} = {sd}' },
        ...(sample ? [{ key: 'se', expr: '{sd} ÷ √{count} = {se}' }] : []),
      ],
    };
  },
});
