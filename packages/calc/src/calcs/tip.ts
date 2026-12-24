import { D, defineCalc, type Decimal, type Step } from '../core/index.ts';

export interface TipInput {
  bill: Decimal;
  tip: Decimal;
  people: Decimal;
  round: 'none' | 'up';
}

export default defineCalc<TipInput>({
  id: 'tip',
  category: 'finance',
  compare: true,
  solve: () => ['bill', 'tip'],
  fields: [
    { id: 'bill', kind: 'number', slider: [1, 300, 1], default: '50', money: true, above: '0' },
    { id: 'tip', kind: 'number', slider: [0, 40, 1], default: '15', suffix: '%', min: '0', max: '1000' },
    { id: 'people', kind: 'number', slider: [1, 20, 1], default: '2', integer: true, min: '1', max: '1000' },
    { id: 'round', wide: true, kind: 'select', options: ['none', 'up'], default: 'none' },
  ],
  compute(i) {
    const exact = i.bill.times(D(100).plus(i.tip)).div(100);
    const share = exact.div(i.people);
    const up = i.round === 'up';
    const each = up ? share.ceil() : share;
    const total = up ? each.times(i.people) : exact;
    const totalTip = total.minus(i.bill);
    const vars = { share: { kind: 'money' as const, v: share } };
    const steps: Step[] = [{ key: 'share', expr: '{bill} × (1 + {tip.n} ÷ 100) ÷ {people} = {share}', vars }];
    if (up) steps.push({ key: 'up', expr: '⌈{share}⌉ = {each}', vars });
    steps.push(
      { key: 'total', expr: '{each} × {people} = {total}' },
      { key: 'totalTip', expr: '{total} − {bill} = {totalTip}' },
    );
    return {
      main: { key: 'each', kind: 'money', v: each },
      caption: 'each',
      more: [
        { key: 'tipEach', kind: 'money', v: totalTip.div(i.people) },
        { key: 'totalTip', kind: 'money', v: totalTip },
        { key: 'total', kind: 'money', v: total },
      ],
      steps,
      notes: total.gt(exact) ? ['rounded'] : [],
    };
  },
});
