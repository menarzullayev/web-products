import { useState } from 'preact/hooks';
import { feedback } from '../settings.ts';
import type { T } from './text.ts';

// [shown, action, kind]. A missing third item is a digit.
type Key = [string, string, string?];
const NUMBERS: Key[] = [
  ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷', 'op'], ['⌫', 'back', 'fn'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×', 'op'], ['( )', '()', 'fn'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−', 'op'], ['%', '%', 'fn'],
  ['0', '0'], ['.', '.'], ['◀', 'left', 'fn'], ['+', '+', 'op'], ['▶', 'right', 'fn'],
];
const FUNCTIONS: Key[] = [
  ['a/b', 'frac', 'fn'], ['x²', '^2', 'fn'], ['xʸ', '^', 'fn'], ['√', '√(', 'fn'], ['∛', '∛(', 'fn'],
  ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['π', 'π', 'fn'], ['e', 'e', 'fn'],
  ['sin⁻¹', 'asin(', 'fn'], ['cos⁻¹', 'acos(', 'fn'], ['tan⁻¹', 'atan(', 'fn'], ['ln', 'ln(', 'fn'], ['log', 'log(', 'fn'],
];

/** The keypad of the notebook and the graph. `own`: the last function keys, which differ between the two. */
export function Pad({ own, enter, comma, t, onPress }: { own: Key[]; enter: string; comma: boolean; t: T; onPress: (action: string) => void }) {
  const [side, setSide] = useState<'numbers' | 'functions'>('numbers');
  const keys = (list: Key[]) =>
    list.map(([label, action, kind]) => {
      const name = t(`key.${action}`);
      return (
        // The field keeps the focus and its caret
        <button key={action} type="button" class="key" data-kind={kind ?? 'num'} data-key={action} aria-label={name.startsWith('⟦') ? undefined : name} onPointerDown={(e) => e.preventDefault()} onClick={() => (feedback(), onPress(action))}>
          {label === '.' && comma ? ',' : label}
        </button>
      );
    });
  return (
    <div class="pad" data-side={side} role="group" aria-label={t('keypad')}>
      <div class="keys pad-functions">{keys([...FUNCTIONS, ...own])}</div>
      <div class="keys pad-numbers">{keys(NUMBERS)}</div>
      <div class="pad-foot">
        <button type="button" class="key pad-side" data-kind="fn" onPointerDown={(e) => e.preventDefault()} aria-pressed={side === 'functions'} onClick={() => setSide(side === 'numbers' ? 'functions' : 'numbers')}>{side === 'numbers' ? <>ƒ(x) <small>{t('functions')}</small></> : '123'}</button>
        <button type="button" class="key" data-kind="eq" data-key="enter" onPointerDown={(e) => e.preventDefault()} onClick={() => (feedback(), onPress('enter'))}>{enter}</button>
      </div>
    </div>
  );
}
