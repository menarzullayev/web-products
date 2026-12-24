import { D, Decimal, defineCalc, type Out, type Step } from '../core/index.ts';

export interface AverageInput {
  values: Decimal[];
}

export default defineCalc<AverageInput>({
  id: 'average',
  category: 'math',
  fields: [{ id: 'values', kind: 'list', default: '4; 8; 8; 15; 16; 21', minItems: 1 }],
  compute({ values }) {
    const sorted = [...values].sort((a, b) => a.comparedTo(b));
    const count = sorted.length;
    const sum = Decimal.sum(...sorted);
    const mid = Math.floor(count / 2);
    const low = sorted[count % 2 ? mid : mid - 1]!;
    const high = sorted[mid]!;
    const median = low.plus(high).div(2);
    const seen = new Map<string, number>();
    for (const v of sorted) seen.set(v.toString(), (seen.get(v.toString()) ?? 0) + 1);
    const top = Math.max(...seen.values());
    const mode: Out =
      top === 1
        ? { key: 'mode', kind: 'text', v: 'noMode' }
        : { key: 'mode', kind: 'list', v: [...seen].filter(([, n]) => n === top).map(([v]) => D(v)) };
    const smallest = sorted[0]!;
    const largest = sorted[count - 1]!;
    const middle: Step = count % 2
      ? { key: 'medianOdd', expr: '{median}' }
      : { key: 'medianEven', expr: '({low} + {high}) ÷ 2 = {median}', vars: { low: { kind: 'number', v: low }, high: { kind: 'number', v: high } } };
    return {
      main: { key: 'result', kind: 'number', v: sum.div(count) },
      caption: 'mean',
      more: [
        { key: 'median', kind: 'number', v: median },
        mode,
        { key: 'sum', kind: 'number', v: sum },
        { key: 'count', kind: 'integer', v: D(count) },
        { key: 'smallest', kind: 'number', v: smallest },
        { key: 'largest', kind: 'number', v: largest },
        { key: 'range', kind: 'number', v: largest.minus(smallest) },
      ],
      steps: [
        { key: 'mean', expr: '{sum} ÷ {count} = {result}' },
        { key: 'sort', expr: '{sorted}', vars: { sorted: { kind: 'list', v: sorted } } },
        middle,
      ],
    };
  },
});
