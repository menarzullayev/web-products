import { CalcError, D, defineCalc, type Decimal } from '../core/index.ts';

export interface GradeInput {
  mode: 'weighted' | 'final';
  items: { name: string; score: Decimal; weight: Decimal }[];
  current: Decimal;
  wanted: Decimal;
  finalWeight: Decimal;
}

export default defineCalc<GradeInput>({
  id: 'grade',
  category: 'everyday',
  modes: ['weighted', 'final'],
  fields: [
    {
      id: 'items', kind: 'rows', modes: ['weighted'], minRows: 1, maxRows: 30,
      columns: [
        { id: 'name', kind: 'text', default: '', maxLength: 40, optional: true },
        { id: 'score', kind: 'number', default: '', suffix: '%', min: '0' },
        { id: 'weight', kind: 'number', default: '', suffix: '%', min: '0' },
      ],
      rows: [{ score: '88', weight: '30' }, { score: '76', weight: '30' }, { score: '92', weight: '40' }],
    },
    { id: 'current', kind: 'number', default: '82', suffix: '%', min: '0', modes: ['final'] },
    { id: 'wanted', kind: 'number', default: '85', suffix: '%', min: '0', modes: ['final'] },
    { id: 'finalWeight', kind: 'number', default: '30', suffix: '%', above: '0', max: '100', modes: ['final'] },
  ],
  compute(i) {
    if (i.mode === 'final') {
      const share = i.finalWeight.div(100);
      const needed = i.wanted.minus(i.current.times(D(1).minus(share))).div(share);
      return {
        main: { key: 'needed', kind: 'percent', v: needed, digits: 2 },
        caption: 'final',
        steps: [{ key: 'final', expr: '({wanted.n} − {current.n} × (1 − {finalWeight.n} ÷ 100)) ÷ ({finalWeight.n} ÷ 100) = {needed.n}' }],
        notes: needed.gt(100) ? ['over100'] : needed.lte(0) ? ['alreadySafe'] : [],
      };
    }
    let total = D(0);
    let sum = D(0);
    for (const r of i.items) {
      total = total.plus(r.weight);
      sum = sum.plus(r.score.times(r.weight));
    }
    if (total.isZero()) throw new CalcError('divzero');
    const number = (v: Decimal) => ({ kind: 'number' as const, v });
    return {
      main: { key: 'average', kind: 'percent', v: sum.div(total), digits: 2 },
      caption: 'weighted',
      // Plain ranges, not letters: letter limits differ between schools
      scale: { value: sum.div(total).toNumber(), min: 0, bands: [{ key: 'below50', to: 50 }, { key: 'from50', to: 70 }, { key: 'from70', to: 85 }, { key: 'from85', to: 100 }] },
      more: [{ key: 'totalWeight', kind: 'percent', v: total }],
      steps: [
        { key: 'products' },
        { key: 'divide', expr: '{sum} ÷ {totalWeight.n} = {average.n}', vars: { sum: number(sum) } },
      ],
      notes: total.eq(100) ? [] : ['weightsNot100'],
    };
  },
});
