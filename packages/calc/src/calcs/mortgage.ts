import { amortize, monthsOf, paymentOf, scheduleChart, scheduleTable } from '../core/amortization.ts';
import { D, defineCalc, type Decimal } from '../core/index.ts';

const COSTS = ['tax', 'insurance', 'pmi', 'other'] as const;

export interface MortgageInput {
  price: Decimal;
  down?: Decimal;
  rate: Decimal;
  years: Decimal;
  /** Per year. */
  tax?: Decimal;
  insurance?: Decimal;
  pmi?: Decimal;
  other?: Decimal;
  /** Per month. */
  fee?: Decimal;
}

export default defineCalc<MortgageInput>({
  id: 'mortgage',
  category: 'finance',
  compare: true,
  solve: () => ['price', 'down', 'rate', 'years'],
  quick: (i) => paymentOf(i.price.minus(i.down ?? 0), i.rate, i.years.times(12)),
  fields: [
    { id: 'price', kind: 'number', slider: [50000, 1000000, 5000], default: '300000', money: true, above: '0', max: '1e15', wide: true },
    { id: 'down', kind: 'number', slider: [0, 500000, 5000], default: '60000', money: true, min: '0', wide: true, optional: true, percentOf: 'price' },
    { id: 'rate', kind: 'number', slider: [0, 20, 0.1], default: '6.5', suffix: '%', min: '0', max: '1000' },
    { id: 'years', kind: 'number', slider: [1, 40, 1], default: '30', above: '0', max: '50', unit: { metric: 'yr', imperial: 'yr' }, choices: ['yr', 'mo'] },
    // Rates of taxes and insurance differ by country, so every extra cost starts empty
    ...COSTS.map((id) => ({ id, kind: 'number' as const, default: '', money: true, min: '0', max: '1e15', optional: true, more: true, wide: true, percentOf: 'price' })),
    { id: 'fee', kind: 'number', default: '', money: true, min: '0', max: '1e15', optional: true, more: true, wide: true },
  ],
  validate(i): Record<string, string> | null {
    if (i.down?.gte(i.price)) return { down: 'down' };
    return monthsOf(i.years).isInteger() ? null : { years: 'months' };
  },
  compute(i) {
    const down = i.down ?? D(0);
    const loan = i.price.minus(down);
    const n = monthsOf(i.years).toNumber();
    const s = amortize(loan, i.rate, n);
    const perMonth = [...COSTS.map((key) => ({ key, v: i[key]?.div(12) })), { key: 'fee', v: i.fee }].filter((c): c is { key: string; v: Decimal } => !!c.v && !c.v.isZero());
    const extra = perMonth.reduce((sum, c) => sum.plus(c.v), D(0));
    const vars = {
      r: { kind: 'number' as const, v: i.rate.div(1200) },
      n: { kind: 'integer' as const, v: D(n) },
      down: { kind: 'money' as const, v: down },
      extra: { kind: 'money' as const, v: extra },
    };
    return {
      main: { key: 'payment', kind: 'money', v: s.payment },
      caption: 'payment',
      more: [
        ...(perMonth.length ? [{ key: 'monthly', kind: 'money' as const, v: s.payment.plus(extra) }] : []),
        { key: 'loan', kind: 'money', v: loan },
        { key: 'downPct', kind: 'percent', v: down.div(i.price).times(100), digits: 2 },
        { key: 'totalInterest', kind: 'money', v: s.totalInterest },
        { key: 'totalPaid', kind: 'money', v: s.totalPaid },
      ],
      // With no extra costs the first month still splits into principal and interest
      parts: [{ key: 'firstPrincipal', v: s.rows[0]!.principal }, { key: 'firstInterest', v: s.rows[0]!.interest }, ...perMonth].filter((p) => !p.v.isZero()),
      steps: [
        { key: 'loan', expr: '{price} − {down} = {loan}', vars },
        ...(i.rate.isZero()
          ? [{ key: 'zero', expr: '{loan} ÷ {n} = {payment}', vars }]
          : [
              { key: 'rate', expr: '{rate.n} ÷ 100 ÷ 12 = {r}', vars },
              { key: 'payment', expr: '{loan} × {r} ÷ (1 − (1 + {r})^(−{n})) = {payment}', vars },
            ]),
        ...(perMonth.length ? [{ key: 'monthly', expr: '{payment} + {extra} = {monthly}', vars }] : []),
      ],
      table: scheduleTable(s),
      chart: scheduleChart(s),
    };
  },
});
