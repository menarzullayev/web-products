import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { MathfieldElement } from 'mathlive';
import type { Prefs } from '@wp/calc';
import { exprToLatex, latexToExpr } from '@wp/calc/core/latex';

type Field = typeof MathfieldElement;
let math: Promise<Field> | undefined;
/** The maths field is large, so it loads after the page already works with plain text. */
export const loadMath = () =>
  // The address of the stylesheet only: imported directly, it would block every page
  (math ??= Promise.all([import('mathlive'), import('mathlive/fonts.css?url')]).then(([m, css]) => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: css.default }));
    m.MathfieldElement.fontsDirectory = null;
    m.MathfieldElement.soundsDirectory = null;
    // The site has its own sound setting; without this the library starts the audio system on the first key
    Object.assign(m.MathfieldElement, { playSound: async () => {} });
    return m.MathfieldElement;
  }));

export interface InputApi { press: (action: string) => void; focus: () => void }
export interface MathInputProps {
  id: string;
  label: string;
  /** Always with a decimal point; shown with the visitor's own decimal mark. */
  value: string;
  /** The loaded maths field, or undefined for a plain text box. */
  math?: Field;
  prefs: Prefs;
  invalid?: string;
  api: { current: InputApi | null };
  onText: (text: string) => void;
  onFocus: () => void;
  /** The box exists: a new line takes the focus at once, so that no key is lost. */
  onMount: () => void;
  /** Return true when the key was handled. */
  onKey: (e: KeyboardEvent, empty: boolean) => boolean;
}

const SHORTCUTS: Record<string, string> = {
  '*': '\\times', '×': '\\times', sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', ln: '\\ln', log: '\\log',
  pi: '\\pi', sqrt: '\\sqrt{#?}', cbrt: '\\sqrt[3]{#?}', abs: '\\left|#?\\right|', ans: '\\mathrm{ans}',
};
const KEY_TEX: Record<string, string> = {
  '÷': '\\frac{#@}{#?}', frac: '\\frac{#@}{#?}', '×': '\\times', '−': '-', '%': '\\%', π: '\\pi', ans: '\\mathrm{ans}', '^': '^{#?}', '^2': '^{2}', '()': '\\left(#?\\right)',
  '√(': '\\sqrt{#?}', '∛(': '\\sqrt[3]{#?}', 'abs(': '\\left|#?\\right|', 'asin(': '\\arcsin\\left(#?\\right)', 'acos(': '\\arccos\\left(#?\\right)', 'atan(': '\\arctan\\left(#?\\right)',
};

export function MathInput(p: MathInputProps) {
  return p.math ? <Natural {...p} math={p.math} /> : <Plain {...p} />;
}

function Plain({ id, label, value, prefs, invalid, api, onText, onFocus, onKey, onMount }: MathInputProps) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(onMount, []);
  const comma = prefs.format !== 'point';
  const out = (s: string) => onText(s.replace(/,/g, '.'));
  api.current = {
    focus: () => {
      input.current?.focus();
      input.current?.setSelectionRange(value.length, value.length);
    },
    press: (action) => {
      const el = input.current!;
      const from = el.selectionStart ?? value.length;
      const to = el.selectionEnd ?? from;
      const place = (at: number) => requestAnimationFrame(() => el.setSelectionRange(at, at));
      if (action === 'left' || action === 'right') return place(Math.min(Math.max(from + (action === 'left' ? -1 : 1), 0), value.length));
      const next = pressText(value, from, to, action === 'frac' ? '÷' : action);
      onText(next.value);
      place(next.caret);
    },
  };
  return (
    <input ref={input} id={id} class="field-input math-text" type="text" inputMode="none" autocomplete="off" autocapitalize="off" spellcheck={false} maxLength={500} aria-label={label}
      aria-invalid={invalid ? true : undefined} aria-describedby={invalid} value={comma ? value.replace(/\./g, ',') : value}
      onInput={(e) => out(e.currentTarget.value)} onFocus={onFocus} onKeyDown={(e) => onKey(e, !e.currentTarget.value) && e.preventDefault()} />
  );
}

/** What a key of the on-screen keypad does to plain text. */
export function pressText(value: string, from: number, to: number, action: string): { value: string; caret: number } {
  if (action === 'clear') return { value: '', caret: 0 };
  let text = action;
  let start = from;
  if (action === 'back') {
    text = '';
    if (from === to) start = Math.max(0, from - (/(?:(?:a?(?:sin|cos|tan)|ln|log|abs|√|∛)\(|ans)$/.exec(value.slice(0, from))?.[0].length ?? 1));
  } else if (action === '()') {
    const before = value.slice(0, from);
    const open = before.split('(').length - before.split(')').length;
    text = open > 0 && /[\d)%!πesx]$/.test(before) ? ')' : '(';
  }
  return { value: value.slice(0, start) + text + value.slice(to), caret: start + text.length };
}

function Natural({ id, label, value, math: Field, prefs, invalid, api, onText, onFocus, onKey, onMount }: MathInputProps & { math: Field }) {
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  /** What the field shows, and what it has sent that has not come back yet: a late echo must not overwrite newer typing. */
  const shown = useRef(value);
  const sent = useRef<string[]>([]);
  const latest = useRef({ onText, onFocus, onKey, value });
  latest.current = { onText, onFocus, onKey, value };
  const comma = prefs.format !== 'point';

  useLayoutEffect(() => {
    const el = new Field();
    field.current = el;
    el.id = id;
    el.className = 'math-natural';
    host.current!.replaceChildren(el);
    // The page has its own keypad
    el.mathVirtualKeyboardPolicy = 'manual';
    // A two-digit power is as common as a one-digit one
    el.smartSuperscript = false;
    el.menuItems = [];
    el.inlineShortcuts = SHORTCUTS;
    el.setValue(exprToLatex(latest.current.value, comma), { silenceNotifications: true });
    shown.current = latest.current.value;
    el.addEventListener('input', () => {
      // Signs without a meaning here stay visible and are reported as unreadable
      const text = latexToExpr(el.getValue('latex')) ?? `${el.getValue('ascii-math')}?`;
      shown.current = text;
      sent.current.push(text);
      latest.current.onText(text);
    });
    el.addEventListener('focusin', () => latest.current.onFocus());
    el.addEventListener('keydown', (e) => {
      if (latest.current.onKey(e, !el.value)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, { capture: true });
    return () => el.remove();
  }, [Field]);

  useEffect(() => {
    Field.decimalSeparator = comma ? ',' : '.';
    const echo = sent.current.indexOf(value);
    sent.current = echo < 0 ? [] : sent.current.slice(echo + 1);
    if (value === shown.current || echo >= 0) return;
    shown.current = value;
    field.current!.setValue(exprToLatex(value, comma), { silenceNotifications: true });
  }, [value, comma]);
  useEffect(() => {
    const el = field.current!;
    el.setAttribute('aria-label', label);
    if (invalid) el.setAttribute('aria-describedby', invalid);
    else el.removeAttribute('aria-describedby');
  }, [label, invalid, Field]);

  api.current = {
    focus: () => {
      const el = field.current;
      if (!el) return;
      el.focus();
      // The library hands the focus to its hidden input only after 60 ms, and keys typed until then would be lost
      el.shadowRoot?.querySelector<HTMLElement>('.ML__keyboard-sink')?.focus({ preventScroll: true });
      el.executeCommand('moveToMathfieldEnd');
    },
    press: (action) => {
      const el = field.current!;
      if (action === 'left') el.executeCommand('moveToPreviousChar');
      else if (action === 'right') el.executeCommand('moveToNextChar');
      else if (action === 'back') el.executeCommand('deleteBackward');
      else if (action === 'clear') {
        el.setValue('');
        el.dispatchEvent(new Event('input'));
        return;
      } else {
        const call = /^([a-z]+)\($/.exec(action);
        el.insert(action === '.' ? (comma ? '{,}' : '.') : KEY_TEX[action] ?? (call ? `\\${call[1]}\\left(#?\\right)` : action), { focus: true, selectionMode: /#\?/.test(KEY_TEX[action] ?? (call ? '#?' : '')) ? 'placeholder' : 'after' });
      }
      if (action !== 'left' && action !== 'right') el.dispatchEvent(new Event('input'));
    },
  };
  useLayoutEffect(onMount, []);
  return <div ref={host} class="math-host" />;
}
