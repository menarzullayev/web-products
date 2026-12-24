import type { Decimal } from './decimal.ts';
import type { EvalOptions } from './expr.ts';
import type { Result } from './types.ts';

/** Collects one note per `a ± b%`, for example "10% of 100 is 10; it was added". */
export function percentNotes(): { onPercent: NonNullable<EvalOptions['onPercent']>; notes: NonNullable<Result['notes']> } {
  const notes: NonNullable<Result['notes']> = [];
  const number = (v: Decimal) => ({ kind: 'number' as const, v });
  return {
    notes,
    onPercent: (amount, base, minus) => void (notes.length < 3 && notes.push({ key: minus ? 'percentOff' : 'percentAdded', vars: { amount: number(amount), base: number(base) } })),
  };
}
