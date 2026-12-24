import type { Decimal } from './decimal.ts';
import { evaluate } from './expr.ts';
import { SCIENTIFIC } from './functions.ts';
import { percentNotes } from './percent-notes.ts';
import { CalcError, type Result } from './types.ts';

export type Line = { ok: true; v: Decimal; notes: NonNullable<Result['notes']> } | { ok: false; error: string } | null;

/** Every line on its own; `ans` is the result of the nearest filled line above. Text has a decimal point; an empty line gives null. */
export function evaluateLines(lines: readonly string[], angle: 'deg' | 'rad'): Line[] {
  let ans: Decimal | undefined;
  return lines.map((text) => {
    if (!text.trim()) return null;
    try {
      if (!ans && /ans/.test(text)) throw new CalcError('ans');
      const { notes, onPercent } = percentNotes();
      const v = evaluate(text, { angle, functions: SCIENTIFIC, onPercent, vars: ans && { ans } });
      ans = v;
      return { ok: true, v, notes };
    } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      // An older result would be a silent mistake, so a broken line leaves nothing to refer to
      ans = undefined;
      return { ok: false, error: e.key };
    }
  });
}

/** Steps back and forward. Quick typing in the same place counts as one step. */
export class Undo<S> {
  private past: S[] = [];
  private future: S[] = [];
  private last = { key: '', at: 0 };
  constructor(public now: S, private limit = 200) {}
  set(next: S, key = '', at = Date.now()) {
    if (!key || key !== this.last.key || at - this.last.at > 1000) this.past = [...this.past, this.now].slice(-this.limit);
    this.last = { key, at };
    this.future = [];
    this.now = next;
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo() { this.move(this.past, this.future); }
  redo() { this.move(this.future, this.past); }
  private move(from: S[], to: S[]) {
    const next = from.pop();
    if (next === undefined) return;
    to.push(this.now);
    this.now = next;
    this.last = { key: '', at: 0 };
  }
}
