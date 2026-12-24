import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/core/expr.ts';
import { SCIENTIFIC } from '../src/core/functions.ts';
import { exprToLatex, latexToExpr } from '../src/core/latex.ts';
import { CalcError, D } from '../src/index.ts';

const value = (s: string) => evaluate(s, { angle: 'deg', functions: SCIENTIFIC, vars: { ans: D(7), x: D(3) } });

describe('natural entry', () => {
  // The value of the LaTeX is worked out by hand
  it.each([
    ['\\frac{1}{2}', '0.5'], ['\\frac12', '0.5'], ['2\\frac{1}{2}', '1'], ['\\frac{1}{2}^{2}', '0.25'], ['\\frac{1+2}{3\\cdot4}', '0.25'], ['1\\div4', '0.25'],
    ['\\sqrt{16}', '4'], ['\\sqrt[3]{27}', '3'], ['\\sqrt[4]{16}', '2'], ['2^{3+1}', '16'], ['2^3', '8'], ['\\left(1+2\\right)^2', '9'],
    ['\\sin\\left(30\\right)', '0.5'], ['\\sin30', '0.5'], ['\\sin^2\\left(30\\right)', '0.25'], ['\\sin^{-1}\\left(0.5\\right)', '30'], ['\\arcsin\\left(1\\right)', '90'],
    ['\\log_{2}\\left(8\\right)', '3'], ['\\log\\left(100\\right)', '2'], ['\\left|-3\\right|+1', '4'], ['\\left\\vert-3\\right\\vert', '3'], ['5!', '120'], ['50+10\\%', '55'],
    ['1{,}5\\times2', '3'], ['\\mathrm{ans}+1', '8'], ['2x', '6'], ['\\operatorname{ans}^2', '49'], ['\\mleft(4\\mright)2', '8'], ['\\frac{\\frac{1}{2}}{2}', '0.25'], ['-\\frac{3}{4}', '-0.75'],
  ])('%s = %s', (latex, want) => {
    const text = latexToExpr(latex)!;
    expect(value(text).toSignificantDigits(25).toString(), text).toBe(want);
  });
  it.each(['1÷2', '(1+2)×3÷4', '√(16)^2+sin(30)', '2^-3', '2^3^2', '(2^3)^2', '-3^2', '(-3)^2', 'abs(-4)×2', '∛(8)÷2', '100+10%', '100+(10%)', '5!÷3!', 'ans÷(x+1)', '1.5×10^-4', '7−(3−2)', '12÷(6÷2)', '12÷6÷2', '2(3+4)', 'ln(e^2)', 'atan(1)', '(1÷2)^3', 'log(10)^2'])('%s keeps its value on the way there and back', (text) => {
    const back = latexToExpr(exprToLatex(text))!;
    expect(value(back).minus(value(text)).abs().lt('1e-25'), `${exprToLatex(text)} → ${back}`).toBe(true);
    // A second trip changes nothing more
    expect(latexToExpr(exprToLatex(back))).toBe(back);
    expect(latexToExpr(exprToLatex(text, true))).toBe(back);
  });
  it('an empty gap means: not finished', () => {
    for (const latex of ['\\frac{1}{\\placeholder{}}', '\\sqrt{}', '2^{\\placeholder{}}', '\\sin\\left(\\placeholder{}\\right)', '\\frac{}{2}']) {
      const text = latexToExpr(latex)!;
      try {
        value(text);
        expect.unreachable(latex);
      } catch (e) {
        expect((e as CalcError).key, `${latex} → ${text}`).toBe('incomplete');
      }
      expect(exprToLatex(text)).toContain('\\placeholder{}');
    }
    expect(exprToLatex('7+')).toBe('7+\\placeholder{}');
    expect(exprToLatex('')).toBe('');
  });
  it('keeps a multiplication that was not written', () => {
    expect(exprToLatex('x^2−2x−3')).toBe('x^{2}-2x-3');
    expect(exprToLatex('2×x')).toBe('2\\times x');
    expect(latexToExpr(exprToLatex('2√(x)(x+1)'))).toBe('2√(x)(x+1)');
  });
  it('writes the decimal comma', () => expect(exprToLatex('1.5+x', true)).toBe('1{,}5+x'));
  it('refuses what has no meaning here', () => {
    for (const latex of ['\\int x', 'y+1', '\\alpha']) expect(latexToExpr(latex)).toBeNull();
  });
});
