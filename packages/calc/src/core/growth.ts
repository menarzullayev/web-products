import { D, type Decimal } from './decimal.ts';
import { CalcError, type Chart, type Table } from './types.ts';

/** Balance after `months`: deposits at the end of each month, `m` is the monthly rate as a fraction. */
export function balanceAfter(start: Decimal, deposit: Decimal, m: Decimal, months: number | Decimal): Decimal {
  const g = m.plus(1).pow(months);
  const v = start.times(g).plus(deposit.times(m.isZero() ? months : g.minus(1).div(m)));
  if (v.gt('1e100')) throw new CalcError('overflow');
  return v;
}

/** Year-by-year table and chart; the last year can be a part year. */
export function growth(start: Decimal, deposit: Decimal, m: Decimal, months: number): { table: Table; chart?: Chart } {
  const rows: Decimal[][] = [];
  for (let k = Math.min(12, months); k > 0; k = k === months ? 0 : Math.min(k + 12, months)) {
    const deposited = start.plus(deposit.times(k));
    const balance = balanceAfter(start, deposit, m, k);
    rows.push([D(k).div(12).toDecimalPlaces(2), deposited, balance.minus(deposited), balance]);
  }
  const all = [[D(0), start, D(0)], ...rows];
  return {
    table: { cols: [{ key: 'year', kind: 'number' }, { key: 'deposited', kind: 'money' }, { key: 'interest', kind: 'money' }, { key: 'balance', kind: 'money' }], rows },
    // A stacked area cannot show interest below zero
    chart: m.isNegative()
      ? undefined
      : {
          type: 'stack',
          xKey: 'year',
          x: all.map((r) => r[0]!.toNumber()),
          series: [
            { key: 'deposited', values: all.map((r) => r[1]!.toNumber()) },
            { key: 'interest', values: all.map((r) => r[2]!.toNumber()) },
          ],
          money: true,
        },
  };
}
