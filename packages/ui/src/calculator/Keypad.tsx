import { useRef, useState } from 'preact/hooks';
import type { Prefs } from '@wp/calc';
import { feedback } from '../settings.ts';
import type { T } from './text.ts';

// [shown, inserted, kind]. A missing third item is a digit.
type Key = [string, string, string?];
const BASIC: Key[] = [
  ['C', 'clear', 'fn'], ['( )', '()', 'fn'], ['%', '%', 'fn'], ['÷', '÷', 'op'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'op'],
  ['0', '0'], ['.', '.'], ['⌫', 'back', 'fn'], ['=', '=', 'eq'],
];

interface Props {
  common: Record<string, unknown>;
  value: string;
  prefs: Prefs;
  t: T;
  onInput: (v: string) => void;
  onEnter: () => void;
}
export function Keypad({ common, value, prefs, t, onInput, onEnter }: Props) {
  const input = useRef<HTMLInputElement>(null);
  // What stands here on arrival, or after `=`, gives way to the first digit, as on any calculator
  const [fresh, setFresh] = useState(true);
  const type = (v: string) => {
    setFresh(false);
    onInput(v);
  };
  const press = (action: string) => {
    feedback();
    const el = input.current!;
    if (action === '=') {
      setFresh(true);
      return onEnter();
    }
    const replaces = fresh && /^[\d.(]/.test(action);
    if (action === 'clear') return type('');
    if (replaces) return type(action === '()' ? '(' : action === '.' && prefs.format !== 'point' ? ',' : action);
    const from = el.selectionStart ?? value.length;
    const to = el.selectionEnd ?? from;
    let text = action === '.' && prefs.format !== 'point' ? ',' : action;
    let start = from;
    if (action === 'back') {
      text = '';
      if (from === to) start = Math.max(0, from - 1);
    } else if (action === '()') {
      const before = value.slice(0, from);
      const open = before.split('(').length - before.split(')').length;
      text = open > 0 && /[\d)%]$/.test(before) ? ')' : '(';
    }
    type(value.slice(0, start) + text + value.slice(to));
    const caret = start + text.length;
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  };
  const keys = (list: Key[]) =>
    list.map(([label, action, kind]) => (
      <button key={label} type="button" class="key" data-kind={kind ?? 'num'} data-key={action} aria-label={t(`key.${action}`).startsWith('⟦') ? undefined : t(`key.${action}`)} onClick={() => press(action)}>
        {label === '.' && prefs.format !== 'point' ? ',' : label}
      </button>
    ));
  return (
    <>
      <div class="field-box expr-box">
        <input
          ref={input}
          class="field-input"
          type="text"
          inputMode="none"
          autocomplete="off"
          spellcheck={false}
          maxLength={500}
          {...common}
          value={value}
          data-fresh={fresh ? '' : undefined}
          onPointerDown={() => setFresh(false)}
          onInput={(e) => type(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === '=') {
              e.preventDefault();
              setFresh(true);
              onEnter();
            }
          }}
        />
      </div>
      <div class="keypad" role="group" aria-label={t('keypad')}>
        <div class="keys">{keys(BASIC)}</div>
      </div>
    </>
  );
}
