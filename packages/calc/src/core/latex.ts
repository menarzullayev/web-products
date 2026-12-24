import { parse, type Ast } from './expr.ts';

/**
 * Text and LaTeX for natural entry. Only text is stored and calculated; LaTeX is what the maths field shows.
 * `□` marks a gap that is still empty: the parser reports it as unfinished.
 */
export const GAP = '□';
const NAMES = ['π', 'pi', 'e', 'ans', 'x', GAP];
const TO_TEX: Record<string, string> = { asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', sin: '\\sin', cos: '\\cos', tan: '\\tan', ln: '\\ln', log: '\\log' };
const NAME_TEX: Record<string, string> = { π: '\\pi', pi: '\\pi', ans: '\\mathrm{ans}', [GAP]: '\\placeholder{}' };

const bare = (n: Ast): Ast => (n.t === 'call' && !n.f ? bare(n.a) : n);
function tex(n: Ast): string {
  switch (n.t) {
    case 'num': return n.v;
    case 'name': return NAME_TEX[n.v] ?? n.v;
    case 'neg': return `-${tex(n.a)}`;
    case 'post': return `${tex(n.a)}${n.op === '%' ? '\\%' : '!'}`;
    case 'call':
      if (n.f === '√' || n.f === 'sqrt') return `\\sqrt{${tex(n.a)}}`;
      if (n.f === '∛' || n.f === 'cbrt') return `\\sqrt[3]{${tex(n.a)}}`;
      if (n.f === 'abs') return `\\left|${tex(n.a)}\\right|`;
      // Brackets that only held a fraction together are not needed around \frac
      if (!n.f && n.a.t === 'bin' && n.a.op === '÷') return tex(n.a);
      return `${n.f ? TO_TEX[n.f] : ''}\\left(${tex(n.a)}\\right)`;
    case 'bin':
      if (n.op === '÷') return `\\frac{${tex(bare(n.a))}}{${tex(bare(n.b))}}`;
      if (n.op === '^') return `${n.a.t === 'call' && !n.a.f ? `\\left(${tex(n.a.a)}\\right)` : tex(n.a)}^{${tex(bare(n.b))}}`;
      if (n.implicit) return `${tex(n.a)}${tex(n.b)}`;
      return `${tex(n.a)}${{ '+': '+', '−': '-', '×': '\\times ' }[n.op]}${tex(n.b)}`;
  }
}

/** Text with a decimal point → LaTeX. Unfinished text is completed with a gap; what cannot be read is shown sign by sign. */
export function exprToLatex(text: string, comma = false): string {
  if (!text.trim()) return '';
  let out: string | undefined;
  for (const t of [text, text + GAP]) {
    try {
      out = tex(parse(t, NAMES, true));
      break;
    } catch {
      // Tried again with a gap at the end
    }
  }
  out ??= text.replace(/[×*]/g, '\\times ').replace(/÷/g, '/').replace(/−/g, '-').replace(/%/g, '\\%').replace(/π/g, '\\pi ').replace(/√/g, '\\surd ').replaceAll(GAP, '\\placeholder{}');
  return comma ? out.replace(/(\d)\.(?=\d)|(\d)\.|\.(?=\d)/g, (_, a: string, b: string) => `${a ?? b ?? ''}{,}`) : out;
}

const COMMAND: Record<string, string> = {
  times: '×', cdot: '×', ast: '×', div: '÷', pi: 'π', exponentialE: 'e', '%': '%', lbrack: '(', rbrack: ')', lparen: '(', rparen: ')', '{': '(', '}': ')',
  sin: 'sin', cos: 'cos', tan: 'tan', ln: 'ln', log: 'log', arcsin: 'asin', arccos: 'acos', arctan: 'atan', surd: '√',
};
const SKIP = ['left', 'right', 'mleft', 'mright', 'bigl', 'bigr', 'displaystyle', 'textstyle', ',', ';', ':', '!', ' ', 'quad'];
const FUNCTION = /^(a?(sin|cos|tan)|ln|log)$/;

/** LaTeX of the maths field → text with a decimal point. Returns null for something that has no meaning here. */
export function latexToExpr(latex: string): string | null {
  const tokens = latex.match(/\\[a-zA-Z]+|\\.|[^\s]/g) ?? [];
  let at = 0;
  let known = true;
  const wrap = (s: string) => (/^(?:[\d.]+|π|e|x|ans|□)$/.test(s) || closes(s) ? s : `(${s || GAP})`);
  /** One pair of brackets, or a function call, around the whole text. */
  const closes = (s: string) => {
    const open = /^(?:a?(?:sin|cos|tan)|ln|log|abs|√|∛)?\(/.exec(s);
    if (!open) return false;
    let depth = 0;
    for (let i = open[0].length - 1; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')' && !--depth) return i === s.length - 1;
    }
    return false;
  };
  const group = (): string => {
    if (tokens[at] !== '{') return at < tokens.length ? atom() : GAP;
    at++;
    const inner = list('}');
    at++;
    return inner;
  };
  const list = (end?: string): string => {
    let out = '';
    while (at < tokens.length && tokens[at] !== end) {
      const next = item();
      // 2 followed by a number from another part would join into one number
      out += /[\d.]$/.test(out) && /^\d/.test(next.text) && !next.digit ? `×${next.text}` : next.text;
    }
    return out;
  };
  const item = (): { text: string; digit: boolean } => {
    const digit = /^[\d.,]$/.test(tokens[at]!) || (tokens[at] === '{' && tokens[at + 1] === ',' && tokens[at + 2] === '}');
    return { text: atom(), digit };
  };
  const bars = (): string => {
    let out = '';
    while (at < tokens.length && !/^(\||\\vert|\\rvert)$/.test(tokens[at]!) && !(tokens[at] === '\\right' && /^(\||\\r?vert)$/.test(tokens[at + 1] ?? ''))) out += atom();
    if (tokens[at] === '\\right') at++;
    at++;
    return `abs(${out || GAP})`;
  };
  const call = (name: string): string => {
    let power = '';
    let base = '';
    for (let mark; (mark = tokens[at]) === '^' || mark === '_'; ) {
      at++;
      if (mark === '^') power = group();
      else base = group();
    }
    while (tokens[at] === '\\left' || tokens[at] === '\\mleft') at++;
    let arg: string;
    if (tokens[at] === '(') {
      at++;
      let depth = '';
      while (at < tokens.length && tokens[at] !== ')') depth += item().text;
      at++;
      arg = depth || GAP;
    } else {
      // \sin 30 and \ln x without brackets take the next number or name
      arg = '';
      while (at < tokens.length && /^[\d.,]$/.test(tokens[at]!)) arg += atom();
      arg ||= at < tokens.length ? atom() : GAP;
    }
    const inverse = /^[−-]1$/.test(power) && /^(sin|cos|tan)$/.test(name);
    if (inverse) return `a${name}(${arg})`;
    const body = name === 'log' && base && base !== '10' ? `(ln(${arg})÷ln(${base}))` : `${name}(${arg})`;
    return power ? `(${body})^${wrap(power)}` : body;
  };
  function atom(): string {
    const t = tokens[at++]!;
    if (t[0] !== '\\') {
      if (t === '^') return `^${wrap(group())}`;
      if (t === '{') {
        if (tokens[at] === ',' && tokens[at + 1] === '}') return (at += 2), '.';
        const inner = list('}');
        at++;
        return inner;
      }
      if (t === '|') return bars();
      if (t === ',') return '.';
      if (t === '*') return '×';
      if (t === '/') return '÷';
      if (t === '[') return '(';
      if (t === ']') return ')';
      if (/^[\dex.+()!%−-]$/.test(t)) return t;
      known = false;
      return t;
    }
    const name = t.slice(1);
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const a = group();
      return `(${wrap(a)}÷${wrap(group())})`;
    }
    if (name === 'sqrt') {
      let n = '';
      if (tokens[at] === '[') {
        at++;
        n = list(']');
        at++;
      }
      const a = group() || GAP;
      return !n || n === '2' ? `√(${a})` : n === '3' ? `∛(${a})` : `(${wrap(a)}^(1÷${wrap(n)}))`;
    }
    if (name === 'placeholder') return group() && GAP, GAP;
    if (name === 'mathrm' || name === 'operatorname' || name === 'text') {
      at++;
      let word = '';
      while (at < tokens.length && tokens[at] !== '}') word += tokens[at++];
      at++;
      if (word === 'ans' || word === 'x' || word === 'e') return word;
      if (FUNCTION.test(word)) return call(word);
      known = false;
      return word;
    }
    if (name === 'vert' || name === 'lvert') return bars();
    if (SKIP.includes(name)) return '';
    const text = COMMAND[name];
    if (!text) known = false;
    else if (FUNCTION.test(text)) return call(text);
    return text ?? '';
  }
  const out = list();
  // Brackets around one whole fraction are only needed inside a longer text
  return known ? (closes(out) && /^\(/.test(out) && /÷/.test(out) ? out.slice(1, -1) : out).replace(/\(\)/g, `(${GAP})`) : null;
}
