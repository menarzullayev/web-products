import { balanceAfter, growth } from '../core/growth.ts';
import { monthsOf } from '../core/amortization.ts';
import { D, Decimal, defineCalc } from '../core/index.ts';

const PERIODS = { yearly: 1, halfYearly: 2, quarterly: 4, monthly: 12, daily: 365 };

export interface CompoundInput {
  principal: Decimal;
  monthly?: Decimal;
  rate: Decimal;
  years: Decimal;
  freq: keyof typeof PERIODS;
}

/** The monthly rate that grows like the chosen compounding. */
const monthlyRate = (i: CompoundInput) =>
  i.freq === 'monthly' ? i.rate.div(1200) : i.rate.div(100).div(PERIODS[i.freq]).plus(1).pow(D(PERIODS[i.freq]).div(12)).minus(1);

export default defineCalc<CompoundInput>({
  id: 'compound-interest',
  category: 'finance',
  compare: true,
  solve: () => ['principal', 'monthly', 'rate', 'years'],
  quick: (i) => balanceAfter(i.principal, i.monthly ?? D(0), monthlyRate(i), i.years.times(12)),
  fields: [
    { id: 'principal', wide: true, kind: 'number', slider: [0, 100000, 500], default: '10000', money: true, min: '0' },
    { id: 'rate', kind: 'number', slider: [0, 20, 0.1], default: '5', suffix: '%', min: '-99', max: '1000' },
    { id: 'years', kind: 'number', slider: [1, 50, 1], default: '10', above: '0', max: '100', unit: { metric: 'yr', imperial: 'yr' }, choices: ['yr', 'mo'] },
    { id: 'monthly', kind: 'number', slider: [0, 2000, 10], default: '100', money: true, min: '0', optional: true },
    { id: 'freq', kind: 'select', options: Object.keys(PERIODS), default: 'yearly' },
  ],
  validate: (i) => (monthsOf(i.years).isInteger() ? null : { years: 'months' }),
  compute(i) {
    const n = PERIODS[i.freq];
    const months = monthsOf(i.years).toNumber();
    const deposit = i.monthly ?? D(0);
    const base = i.rate.div(100).div(n).plus(1);
    const m = monthlyRate(i);
    const balance = balanceAfter(i.principal, deposit, m, months);
    const deposited = i.principal.plus(deposit.times(months));
    const vars = {
      m: { kind: 'percent', v: m.times(100), digits: 6 },
      periods: { kind: 'integer', v: D(n) },
      months: { kind: 'integer', v: D(months) },
      dep: { kind: 'money', v: deposit },
    } as const;
    return {
      main: { key: 'balance', kind: 'money', v: balance },
      caption: 'balance',
      more: [
        { key: 'deposited', kind: 'money', v: deposited },
        { key: 'interest', kind: 'money', v: balance.minus(deposited) },
        { key: 'effective', kind: 'percent', v: base.pow(n).minus(1).times(100), digits: 4 },
      ],
      steps: [
        { key: 'rate', expr: '(1 + {rate} ÷ {periods})^({periods} ÷ 12) − 1 = {m}', vars },
        {
          key: 'balance',
          expr: m.isZero()
            ? '{principal} + {dep} × {months} = {balance}'
            : '{principal} × (1 + {m})^{months} + {dep} × ((1 + {m})^{months} − 1) ÷ {m} = {balance}',
          vars,
        },
        { key: 'interest', expr: '{balance} − {deposited} = {interest}' },
      ],
      ...growth(i.principal, deposit, m, months),
    };
  },
});
