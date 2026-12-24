import { evaluate } from '../core/expr.ts';
import { percentNotes } from '../core/percent-notes.ts';
import { CalcError, defineCalc } from '../core/index.ts';

export default defineCalc<{ expr: string }>({
  id: 'basic',
  category: 'math',
  fields: [{ id: 'expr', kind: 'expr', default: '48×12.5+20' }],
  compute(i) {
    try {
      const { notes, onPercent } = percentNotes();
      return { main: { key: 'result', kind: 'number', v: evaluate(i.expr, { angle: 'deg', onPercent }) }, notes };
    } catch (e) {
      if (e instanceof CalcError) e.field = 'expr';
      throw e;
    }
  },
});
