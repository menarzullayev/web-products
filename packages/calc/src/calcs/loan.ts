import { amortize, MAX_MONTHS, monthsOf, paymentOf, scheduleChart, scheduleTable } from '../core/amortization.ts';
import { D, defineCalc, type Decimal } from '../core/index.ts';

export interface LoanInput {
  amount: Decimal;
  rate: Decimal;
  years: Decimal;
}

const term = (i: LoanInput) => monthsOf(i.years);

export default defineCalc<LoanInput>({
  id: 'loan',
  category: 'finance',
  compare: true,
  solve: () => ['amount', 'rate', 'years'],
  quick: (i) => paymentOf(i.amount, i.rate, i.years.times(12)),
  fields: [
    { id: 'amount', kind: 'number', slider: [1000, 60000, 500], default: '20000', money: true, above: '0', max: '1e15', wide: true },
    { id: 'rate', kind: 'number', slider: [0, 30, 0.1], default: '7.5', suffix: '%', min: '0', max: '1000' },
    { id: 'years', kind: 'number', slider: [1, 10, 1], default: '5', above: '0', max: '50', unit: { metric: 'yr', imperial: 'yr' }, choices: ['yr', 'mo'] },
  ],
  validate(i) {
    const n = term(i);
    return n.isInteger() && n.gte(1) && n.lte(MAX_MONTHS) ? null : { years: 'term' };
  },
  compute(i) {
    const n = term(i).toNumber();
    const s = amortize(i.amount, i.rate, n);
    const last = s.rows.at(-1)!.payment;
    const vars = { r: { kind: 'number' as const, v: i.rate.div(1200) }, n: { kind: 'integer' as const, v: D(n) } };
    return {
      main: { key: 'payment', kind: 'money', v: s.payment },
      caption: 'payment',
      more: [
        { key: 'totalInterest', kind: 'money', v: s.totalInterest },
        { key: 'totalPaid', kind: 'money', v: s.totalPaid },
        ...(last.eq(s.payment) ? [] : [{ key: 'lastPayment', kind: 'money' as const, v: last }]),
        { key: 'count', kind: 'integer', v: D(s.rows.length) },
      ],
      steps: i.rate.isZero()
        ? [{ key: 'zero', expr: '{amount} ÷ {n} = {payment}', vars }]
        : [
            { key: 'rate', expr: '{rate.n} ÷ 100 ÷ 12 = {r}', vars },
            { key: 'payment', expr: '{amount} × {r} ÷ (1 − (1 + {r})^(−{n})) = {payment}', vars },
          ],
      table: scheduleTable(s),
      chart: scheduleChart(s),
    };
  },
});
