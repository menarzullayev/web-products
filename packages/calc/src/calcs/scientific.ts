import { evaluate } from '../core/expr.ts';
import { SCIENTIFIC } from '../core/functions.ts';
import { percentNotes } from '../core/percent-notes.ts';
import { CalcError, defineCalc } from '../core/index.ts';

export default defineCalc<{ mode: 'deg' | 'rad'; expr: string }>({
  id: 'scientific',
  category: 'math',
  view: 'notebook',
  modes: ['deg', 'rad'],
  fields: [{ id: 'expr', kind: 'expr', default: 'sin(30)+√(16)^2' }],
  compute(i) {
    try {
      const { notes, onPercent } = percentNotes();
      return { main: { key: 'result', kind: 'number', v: evaluate(i.expr, { angle: i.mode, functions: SCIENTIFIC, onPercent }) }, notes };
    } catch (e) {
      if (e instanceof CalcError) e.field = 'expr';
      throw e;
    }
  },
});
