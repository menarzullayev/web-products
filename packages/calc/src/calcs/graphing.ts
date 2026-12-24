import { compile, extrema, roots } from '../core/graph.ts';
import { CalcError, D, defineCalc } from '../core/index.ts';

const RANGE = 10;
/** The page draws the graph itself; this describes the first function in numbers, for the worked example and the tests. */
export default defineCalc<{ mode: 'rad' | 'deg'; expr: string }>({
  id: 'graphing',
  category: 'math',
  view: 'graph',
  modes: ['rad', 'deg'],
  fields: [{ id: 'expr', kind: 'expr', default: 'x^2−2x−3' }],
  compute(i) {
    try {
      const f = compile(i.expr, i.mode);
      const points = extrema(f, -RANGE, RANGE);
      const at0 = f(0);
      return {
        main: { key: 'roots', kind: 'list', v: roots(f, -RANGE, RANGE).map((x) => D(x)) },
        more: [
          ...(Number.isNaN(at0) ? [] : [{ key: 'atZero', kind: 'number' as const, v: D(at0) }]),
          ...(points[0] ? [{ key: 'turnX', kind: 'number' as const, v: D(points[0].x) }, { key: 'turnY', kind: 'number' as const, v: D(points[0].y) }] : []),
        ],
      };
    } catch (e) {
      if (e instanceof CalcError) e.field = 'expr';
      throw e;
    }
  },
});
