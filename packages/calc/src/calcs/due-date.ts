import { addDays, defineCalc, type Decimal, type PlainDate } from '../core/index.ts';

export interface DueDateInput {
  mode: 'lmp' | 'conception' | 'ivf';
  lmp: PlainDate;
  cycle: Decimal;
  conception: PlainDate;
  transfer: PlainDate;
  embryo: '3' | '5';
}

const START = '2026-11-01';

export default defineCalc<DueDateInput>({
  id: 'due-date',
  category: 'health',
  modes: ['lmp', 'conception', 'ivf'],
  fields: [
    { id: 'lmp', kind: 'date', default: START, modes: ['lmp'] },
    { id: 'cycle', kind: 'number', default: '28', integer: true, min: '20', max: '45', modes: ['lmp'] },
    { id: 'conception', kind: 'date', default: START, modes: ['conception'] },
    { id: 'transfer', kind: 'date', default: START, modes: ['ivf'] },
    { id: 'embryo', kind: 'select', options: ['3', '5'], default: '5', modes: ['ivf'] },
  ],
  compute(i) {
    let due: PlainDate;
    let conceived: PlainDate | undefined;
    let expr: string;
    if (i.mode === 'lmp') {
      const shift = i.cycle.toNumber() - 28;
      due = addDays(i.lmp, 280 + shift);
      conceived = addDays(i.lmp, 14 + shift);
      expr = '{lmp} + 280 + ({cycle} − 28) = {due}';
    } else if (i.mode === 'conception') {
      due = addDays(i.conception, 266);
      expr = '{conception} + 266 = {due}';
    } else {
      const age = Number(i.embryo);
      due = addDays(i.transfer, 266 - age);
      conceived = addDays(i.transfer, -age);
      expr = `{transfer} + 266 − ${age} = {due}`;
    }
    // Pregnancy weeks count from the period date that matches the due date
    const start = addDays(due, -280);
    return {
      main: { key: 'due', kind: 'date', v: due, weekday: true },
      caption: i.mode,
      more: [
        ...(conceived ? [{ key: 'conceived', kind: 'date' as const, v: conceived }] : []),
        { key: 'trimester1', kind: 'date', v: addDays(start, 13 * 7 + 6) },
        { key: 'trimester2', kind: 'date', v: addDays(start, 27 * 7 + 6) },
        { key: 'term', kind: 'date', v: addDays(start, 37 * 7) },
      ],
      steps: [{ key: i.mode, expr }],
    };
  },
});
