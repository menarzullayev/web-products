import { addDays, addMonths, CalcError, compareDates, D, defineCalc, toDays, weekday, type Decimal, type PlainDate } from '../core/index.ts';
import { dateSpan, nonZero } from '../core/span.ts';

export interface DateDifferenceInput {
  mode: 'between' | 'add';
  start: PlainDate;
  end: PlainDate;
  count: 'exclusive' | 'inclusive';
  date: PlainDate;
  op: 'add' | 'subtract';
  years?: Decimal;
  months?: Decimal;
  weeks?: Decimal;
  days?: Decimal;
}

/** Monday to Friday among `n` days starting at `from`. */
function workingDays(from: PlainDate, n: number) {
  const first = weekday(from);
  let total = Math.floor(n / 7) * 5;
  for (let i = 0; i < n % 7; i++) if ((first + i) % 7 % 6 !== 0) total++;
  return total;
}

const FIRST_DAY = toDays({ y: 1, m: 1, d: 1 });
const LAST_DAY = toDays({ y: 9999, m: 12, d: 31 });

function shift(i: DateDifferenceInput): PlainDate {
  const sign = i.op === 'subtract' ? -1 : 1;
  const whole = (v?: Decimal) => v?.toNumber() ?? 0;
  const months = sign * (whole(i.years) * 12 + whole(i.months));
  const index = i.date.y * 12 + i.date.m - 1 + months;
  if (index < 12 || index >= 10000 * 12) throw new CalcError('range');
  const moved = addMonths(i.date, months);
  const days = sign * (whole(i.weeks) * 7 + whole(i.days));
  const n = toDays(moved) + days;
  if (n < FIRST_DAY || n > LAST_DAY) throw new CalcError('range');
  return addDays(moved, days);
}

export default defineCalc<DateDifferenceInput>({
  id: 'date-difference',
  category: 'everyday',
  modes: ['between', 'add'],
  fields: [
    { id: 'start', kind: 'date', default: '2026-01-01', modes: ['between'] },
    { id: 'end', kind: 'date', default: 'today', modes: ['between'] },
    { id: 'count', kind: 'select', options: ['exclusive', 'inclusive'], default: 'exclusive', modes: ['between'], wide: true },
    { id: 'date', kind: 'date', default: '2026-01-31', modes: ['add'] },
    { id: 'op', kind: 'select', options: ['add', 'subtract'], default: 'add', modes: ['add'] },
    { id: 'years', kind: 'number', default: '', integer: true, min: '0', optional: true, modes: ['add'] },
    { id: 'months', kind: 'number', default: '1', integer: true, min: '0', optional: true, modes: ['add'] },
    { id: 'weeks', kind: 'number', default: '', integer: true, min: '0', optional: true, modes: ['add'] },
    { id: 'days', kind: 'number', default: '10', integer: true, min: '0', optional: true, modes: ['add'] },
  ],
  compute(i) {
    if (i.mode === 'add')
      return { main: { key: 'result', kind: 'date', v: shift(i), weekday: true }, caption: i.op };
    const swapped = compareDates(i.end, i.start) < 0;
    const [from, to] = swapped ? [i.end, i.start] : [i.start, i.end];
    const extra = i.count === 'inclusive' ? 1 : 0;
    const days = toDays(to) - toDays(from) + extra;
    const s = dateSpan(from, addDays(to, extra));
    return {
      main: { key: 'total', kind: 'integer', v: D(days) },
      caption: i.count,
      more: [
        { key: 'span', kind: 'span', v: nonZero({ year: s.years, month: s.months, day: s.days }) },
        { key: 'weeks', kind: 'span', v: nonZero({ week: Math.floor(days / 7), day: days % 7 }) },
        { key: 'working', kind: 'integer', v: D(workingDays(from, days)) },
      ],
      notes: swapped ? ['swapped', 'holidays'] : ['holidays'],
    };
  },
});
