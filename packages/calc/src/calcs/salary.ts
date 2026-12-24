import { defineCalc, type Decimal, type Step } from '../core/index.ts';

const PER = ['hour', 'day', 'week', 'month', 'year'] as const;

export interface SalaryInput {
  amount: Decimal;
  per: (typeof PER)[number];
  hours: Decimal;
  days: Decimal;
  weeks: Decimal;
}

const TO_YEAR = {
  hour: '{amount} × {hours} × {weeks} = {year}',
  day: '{amount} × {days} × {weeks} = {year}',
  week: '{amount} × {weeks} = {year}',
  month: '{amount} × 12 = {year}',
};

export default defineCalc<SalaryInput>({
  id: 'salary',
  category: 'finance',
  compare: true,
  fields: [
    { id: 'amount', kind: 'number', default: '25', money: true, min: '0' },
    { id: 'per', kind: 'select', options: PER, default: 'hour' },
    { id: 'hours', kind: 'number', default: '40', above: '0', max: '168' },
    { id: 'days', kind: 'number', default: '5', above: '0', max: '7' },
    { id: 'weeks', kind: 'number', default: '52', above: '0', max: '53' },
  ],
  compute(i) {
    const factor = {
      hour: i.hours.times(i.weeks),
      day: i.days.times(i.weeks),
      week: i.weeks,
      month: 12,
      year: 1,
    }[i.per];
    const year = i.amount.times(factor);
    const week = year.div(i.weeks);
    const steps: Step[] = i.per === 'year' ? [] : [{ key: 'year', expr: TO_YEAR[i.per] }];
    steps.push(
      { key: 'month', expr: '{year} ÷ 12 = {month}' },
      { key: 'fortnight', expr: '{year} ÷ 26 = {fortnight}' },
      { key: 'week', expr: '{year} ÷ {weeks} = {week}' },
      { key: 'day', expr: '{week} ÷ {days} = {day}' },
      { key: 'hour', expr: '{week} ÷ {hours} = {hour}' },
    );
    return {
      main: { key: 'year', kind: 'money', v: year },
      caption: 'year',
      more: [
        { key: 'month', kind: 'money', v: year.div(12) },
        { key: 'fortnight', kind: 'money', v: year.div(26) },
        { key: 'week', kind: 'money', v: week },
        { key: 'day', kind: 'money', v: week.div(i.days) },
        { key: 'hour', kind: 'money', v: week.div(i.hours) },
      ],
      steps,
    };
  },
});
