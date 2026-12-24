import { D, defineCalc, type Decimal } from '../core/index.ts';
import { nonZero } from '../core/span.ts';

export interface TimeDurationInput {
  mode: 'between' | 'sum' | 'convert';
  start: string;
  end: string;
  break?: Decimal;
  rows: { op: 'add' | 'sub'; h?: Decimal; m?: Decimal; s?: Decimal }[];
  hours: Decimal;
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Minutes from start to end; an earlier end belongs to the next day. */
const between = (i: TimeDurationInput) => (minutesOf(i.end) - minutesOf(i.start) + 1440) % 1440;
const column = (id: string) => ({ id, kind: 'number' as const, default: '', min: '0', optional: true });

function seconds(i: TimeDurationInput): Decimal {
  if (i.mode === 'between') return D(between(i)).minus(i.break ?? 0).times(60);
  if (i.mode === 'convert') return i.hours.times(3600);
  return i.rows.reduce((sum, r) => {
    const row = D(0).plus(r.h ?? 0).times(3600).plus(D(0).plus(r.m ?? 0).times(60)).plus(r.s ?? 0);
    return r.op === 'sub' ? sum.minus(row) : sum.plus(row);
  }, D(0));
}

export default defineCalc<TimeDurationInput>({
  id: 'time-duration',
  category: 'everyday',
  modes: ['between', 'sum', 'convert'],
  fields: [
    { id: 'start', kind: 'time', default: '09:00', modes: ['between'] },
    { id: 'end', kind: 'time', default: '17:30', modes: ['between'] },
    { id: 'break', kind: 'number', default: '30', integer: true, min: '0', optional: true, modes: ['between'] },
    {
      id: 'rows',
      kind: 'rows',
      modes: ['sum'],
      columns: [{ id: 'op', kind: 'select', options: ['add', 'sub'], default: 'add' }, column('h'), column('m'), column('s')],
      rows: [
        { op: 'add', h: '2', m: '45' },
        { op: 'add', h: '1', m: '30', s: '20' },
      ],
      minRows: 1,
      maxRows: 30,
    },
    { id: 'hours', kind: 'number', default: '7.75', modes: ['convert'] },
  ],
  validate: (i) => (i.mode === 'between' && i.break?.gt(between(i)) ? { break: 'break' } : null),
  compute(i) {
    const signed = seconds(i);
    const total = signed.abs();
    const notes: string[] = [];
    if (i.mode === 'between' && minutesOf(i.end) < minutesOf(i.start)) notes.push('overnight');
    if (signed.lt(0)) notes.push('negative');
    return {
      main: {
        key: 'result',
        kind: 'span',
        v: nonZero({ hour: total.div(3600).floor(), minute: total.mod(3600).div(60).floor(), second: total.mod(60) }),
      },
      caption: i.mode,
      more: [
        { key: 'decimal', kind: 'number', v: total.div(3600) },
        { key: 'minutes', kind: 'number', v: total.div(60) },
        { key: 'seconds', kind: 'number', v: total },
      ],
      notes,
    };
  },
});
