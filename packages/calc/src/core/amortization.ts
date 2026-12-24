import { D, Decimal } from './decimal.ts';
import type { Chart, Table } from './types.ts';

export interface Payment { n: number; payment: Decimal; principal: Decimal; interest: Decimal; balance: Decimal }
export interface Schedule { payment: Decimal; rows: Payment[]; totalInterest: Decimal; totalPaid: Decimal }

export const MAX_MONTHS = 600;
/** Exact payment, for reverse solving. */
export function paymentOf(principal: Decimal, yearlyRatePercent: Decimal, months: Decimal): Decimal {
  const r = yearlyRatePercent.div(1200);
  return r.isZero() ? principal.div(months) : principal.times(r).div(D(1).minus(r.plus(1).pow(months.neg())));
}
/** A period typed in years or months, as whole months. */
export const monthsOf = (years: Decimal) => years.times(12).toDecimalPlaces(12);
const cents = (v: Decimal) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

/** A monthly schedule in cents. It has fewer rows than `months` when rounding up clears the loan early. */
export function amortize(principal: Decimal, yearlyRatePercent: Decimal, months: number): Schedule {
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS || !principal.gt(0) || yearlyRatePercent.lt(0))
    throw new RangeError('amortize: invalid input');
  const r = yearlyRatePercent.div(1200);
  const payment = cents(paymentOf(principal, yearlyRatePercent, D(months)));
  const rows: Payment[] = [];
  let balance = principal;
  let totalInterest = D(0);
  for (let n = 1; balance.gt(0); n++) {
    const interest = cents(balance.times(r));
    let part = payment.minus(interest);
    // The last payment takes whatever rounding left over
    if (n === months || part.gte(balance)) part = balance;
    balance = balance.minus(part);
    totalInterest = totalInterest.plus(interest);
    rows.push({ n, payment: part.plus(interest), principal: part, interest, balance });
  }
  return { payment, rows, totalInterest, totalPaid: principal.plus(totalInterest) };
}

export const scheduleTable = (s: Schedule): Table => ({
  cols: [
    { key: 'n', kind: 'integer' },
    { key: 'payment', kind: 'money', wide: true },
    { key: 'principal', kind: 'money' },
    { key: 'interest', kind: 'money' },
    { key: 'balance', kind: 'money' },
  ],
  rows: s.rows.map((p) => [p.n, p.payment, p.principal, p.interest, p.balance]),
});

/** Balance left and interest paid so far, at the end of each year (every second year for long loans). */
export function scheduleChart(s: Schedule): Chart {
  const count = s.rows.length;
  const step = 12 * Math.ceil(count / 360);
  const months = [0];
  for (let m = step; m < count; m += step) months.push(m);
  months.push(count);
  let paid = D(0);
  const interest = [0, ...s.rows.map((p) => (paid = paid.plus(p.interest)).toNumber())];
  const start = s.rows[0]!.balance.plus(s.rows[0]!.principal);
  return {
    type: 'line',
    xKey: 'year',
    x: months.map((m) => Math.round((m / 12) * 100) / 100),
    series: [
      { key: 'balance', values: months.map((m) => (m ? s.rows[m - 1]!.balance : start).toNumber()) },
      { key: 'interest', values: months.map((m) => interest[m]!) },
    ],
    money: true,
  };
}
