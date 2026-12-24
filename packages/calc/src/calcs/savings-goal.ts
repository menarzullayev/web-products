import { monthsOf } from '../core/amortization.ts';
import { CalcError, D, Decimal, defineCalc, type Result, type Span } from '../core/index.ts';
import { balanceAfter, growth } from '../core/growth.ts';

export interface SavingsInput {
  mode: 'monthly' | 'time';
  goal: Decimal;
  saved?: Decimal;
  rate: Decimal;
  years: Decimal;
  deposit: Decimal;
}

/** The monthly deposit that reaches the goal, rounded up to a cent. */
function depositFor(i: SavingsInput): Decimal {
  const m = i.rate.div(1200);
  const months = i.years.times(12);
  const short = i.goal.minus(balanceAfter(i.saved ?? D(0), D(0), m, months));
  // 30 digits drop the noise of the last places, so an exact 100 is not rounded up to 100.01
  return short.gt(0) ? short.div(balanceAfter(D(0), D(1), m, months)).toSignificantDigits(30).toDecimalPlaces(2, Decimal.ROUND_UP) : D(0);
}

export default defineCalc<SavingsInput>({
  id: 'savings-goal',
  category: 'finance',
  compare: true,
  // In the other mode the page already finds the time
  solve: (mode) => (mode === 'monthly' ? ['goal', 'saved', 'rate', 'years'] : []),
  quick: depositFor,
  modes: ['monthly', 'time'],
  fields: [
    { id: 'goal', wide: true, kind: 'number', slider: [1000, 100000, 500], default: '20000', money: true, above: '0' },
    { id: 'saved', wide: true, kind: 'number', slider: [0, 50000, 500], default: '2000', money: true, min: '0', optional: true },
    { id: 'rate', kind: 'number', slider: [0, 20, 0.1], default: '4', suffix: '%', min: '0', max: '1000' },
    { id: 'years', kind: 'number', slider: [1, 40, 1], default: '5', above: '0', max: '100', unit: { metric: 'yr', imperial: 'yr' }, choices: ['yr', 'mo'], modes: ['monthly'] },
    { id: 'deposit', kind: 'number', slider: [0, 3000, 10], default: '300', money: true, min: '0', modes: ['time'] },
  ],
  validate(i): Record<string, string> | null {
    if (i.mode === 'monthly') return monthsOf(i.years).isInteger() ? null : { years: 'months' };
    return i.saved?.gte(i.goal) ? { goal: 'reached' } : null;
  },
  compute(i): Result {
    const start = i.saved ?? D(0);
    const m = i.rate.div(1200);
    let months: number;
    let deposit: Decimal;
    if (i.mode === 'monthly') {
      months = monthsOf(i.years).toNumber();
      deposit = depositFor(i);
    } else {
      deposit = i.deposit;
      let b = start;
      for (months = 0; b.lt(i.goal); months++) {
        if (months === 1200) throw new CalcError('never', 'deposit');
        b = b.times(m.plus(1)).plus(deposit);
      }
    }
    const balance = balanceAfter(start, deposit, m, months);
    const deposited = start.plus(deposit.times(months));
    const span: Span = {};
    if (months >= 12) span.year = Math.floor(months / 12);
    if (months % 12) span.month = months % 12;
    const vars = {
      m: { kind: 'percent', v: m.times(100), digits: 6 },
      months: { kind: 'integer', v: D(months) },
      start: { kind: 'money', v: start },
      monthly: { kind: 'money', v: deposit },
    } as const;
    const already = i.mode === 'monthly' && deposit.isZero();
    const forward = m.isZero() ? '{start} + {monthly} × {months} = {balance}' : '{start} × (1 + {m})^{months} + {monthly} × ((1 + {m})^{months} − 1) ÷ {m} = {balance}';
    const backward = m.isZero() ? '({goal} − {start}) ÷ {months} = {monthly}' : '({goal} − {start} × (1 + {m})^{months}) × {m} ÷ ((1 + {m})^{months} − 1) = {monthly}';
    const surplus = start.minus(i.goal);
    if (i.mode === 'monthly' && surplus.gte(0))
      return {
        main: { key: 'monthly', kind: 'text', v: 'reached' },
        caption: 'reached',
        more: [
          { key: 'surplus', kind: 'money', v: surplus },
          { key: 'balance', kind: 'money', v: balance },
        ],
        steps: [{ key: 'surplus', expr: '{start} − {goal} = {surplus}', vars }, ...(m.isZero() ? [] : [{ key: 'rate', expr: '{rate} ÷ 12 = {m}', vars }]), { key: 'grown', expr: m.isZero() ? '{start} = {balance}' : '{start} × (1 + {m})^{months} = {balance}', vars }],
        ...growth(start, deposit, m, months),
      };
    return {
      main: i.mode === 'monthly' ? { key: 'monthly', kind: 'money', v: deposit } : { key: 'time', kind: 'span', v: span },
      caption: i.mode,
      more: [
        { key: 'deposited', kind: 'money', v: deposited },
        { key: 'interest', kind: 'money', v: balance.minus(deposited) },
        { key: 'balance', kind: 'money', v: balance },
        { key: 'months', kind: 'integer', v: D(months) },
      ],
      steps: [
        ...(m.isZero() ? [] : [{ key: 'rate', expr: '{rate} ÷ 12 = {m}', vars }]),
        already
          ? { key: 'already', expr: m.isZero() ? '{start} = {balance}' : '{start} × (1 + {m})^{months} = {balance}', vars }
          : i.mode === 'monthly'
            ? { key: 'monthly', expr: backward, vars }
            : { key: 'time', expr: forward, vars },
      ],
      notes: already ? ['already'] : [],
      ...growth(start, deposit, m, months),
    };
  },
});
