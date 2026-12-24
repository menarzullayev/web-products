import { compareDates, D, defineCalc, toDays, type PlainDate } from '../core/index.ts';
import { birthdayIn, dateSpan, nonZero } from '../core/span.ts';

export interface AgeInput {
  birth: PlainDate;
  on: PlainDate;
}

export default defineCalc<AgeInput>({
  id: 'age',
  category: 'everyday',
  fields: [
    { id: 'birth', kind: 'date', default: '1994-05-17' },
    { id: 'on', kind: 'date', default: 'today' },
  ],
  validate: (i) => (compareDates(i.on, i.birth) < 0 ? { on: 'order' } : null),
  compute({ birth, on }) {
    const s = dateSpan(birth, on, true);
    const days = toDays(on) - toDays(birth);
    const thisYear = birthdayIn(birth, on.y);
    const next = compareDates(thisYear, on) < 0 ? birthdayIn(birth, on.y + 1) : thisYear;
    return {
      main: { key: 'result', kind: 'span', v: nonZero({ year: s.years, month: s.months, day: s.days }) },
      caption: 'age',
      more: [
        { key: 'months', kind: 'integer', v: D(s.total) },
        { key: 'weeks', kind: 'integer', v: D(Math.floor(days / 7)) },
        { key: 'days', kind: 'integer', v: D(days) },
        { key: 'next', kind: 'date', v: next, weekday: true },
        { key: 'until', kind: 'integer', v: D(toDays(next) - toDays(on)) },
        { key: 'born', kind: 'date', v: birth, weekday: true },
      ],
      notes: birth.m === 2 && birth.d === 29 ? ['leapBirthday'] : [],
    };
  },
});
