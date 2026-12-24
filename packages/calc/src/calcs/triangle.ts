import { D, Decimal, defineCalc, type Out, type Step } from '../core/index.ts';
import { acos, atan, cos, sin, toDegrees, toRadians } from '../core/trig.ts';

export interface TriangleInput {
  mode: 'sss' | 'sas' | 'asa' | 'right';
  a: Decimal;
  b: Decimal;
  c: Decimal;
  legA: Decimal;
  legB: Decimal;
  angleA: Decimal;
  angleB: Decimal;
  angleC: Decimal;
}

// Trigonometric results are rounded so that exact cases (90, 60, 5) come out exact
const tidy = (v: Decimal) => v.toSignificantDigits(25);
const angle = (opposite: Decimal, p: Decimal, q: Decimal) => {
  const x = p.times(p).plus(q.times(q)).minus(opposite.times(opposite)).div(p.times(q).times(2));
  return tidy(toDegrees(acos(Decimal.max(-1, Decimal.min(1, x)))));
};
const sinDeg = (d: Decimal) => sin(toRadians(d));
const num = (key: string, v: Decimal): Out => ({ key, kind: 'number', v });
const sorted = (...sides: Decimal[]) => sides.sort((x, y) => y.cmp(x)) as [Decimal, Decimal, Decimal];

export default defineCalc<TriangleInput>({
  id: 'triangle',
  category: 'math',
  modes: ['sss', 'sas', 'asa', 'right'],
  fields: [
    { id: 'a', kind: 'number', default: '7', above: '0', modes: ['sss', 'sas'] },
    { id: 'b', kind: 'number', default: '8', above: '0', modes: ['sss', 'sas'] },
    { id: 'c', kind: 'number', default: '9', above: '0', modes: ['sss', 'asa'] },
    { id: 'angleC', kind: 'number', default: '60', suffix: '°', above: '0', modes: ['sas'] },
    { id: 'angleA', kind: 'number', default: '50', suffix: '°', above: '0', modes: ['asa'] },
    { id: 'angleB', kind: 'number', default: '60', suffix: '°', above: '0', modes: ['asa'] },
    { id: 'legA', kind: 'number', default: '3', above: '0', modes: ['right'] },
    { id: 'legB', kind: 'number', default: '4', above: '0', modes: ['right'] },
  ],
  validate(i): Record<string, string> | null {
    if (i.mode === 'sss') {
      const [x, y, z] = sorted(i.a, i.b, i.c);
      if (z.minus(x.minus(y)).lte(0)) return { [x.eq(i.a) ? 'a' : x.eq(i.b) ? 'b' : 'c']: 'triangle' };
    }
    if (i.mode === 'sas' && i.angleC.gte(180)) return { angleC: 'angles' };
    if (i.mode === 'asa' && i.angleA.plus(i.angleB).gte(180)) return { angleB: 'angles' };
    return null;
  },
  compute(i) {
    let area: Decimal;
    let sides: [Decimal, Decimal, Decimal];
    let angles: [Decimal, Decimal, Decimal];
    let found: Out[] = [];
    let steps: Step[];
    const angleSteps: Step = { key: 'rest', expr: '180° − {alpha}° − {beta}° = {gamma}°' };

    if (i.mode === 'sss') {
      sides = [i.a, i.b, i.c];
      const [x, y, z] = sorted(i.a, i.b, i.c);
      // Heron's formula in the order that loses no digits on thin triangles
      area = x.plus(y.plus(z)).times(z.minus(x.minus(y))).times(z.plus(x.minus(y))).times(x.plus(y.minus(z))).sqrt().div(4);
      const alpha = angle(i.a, i.b, i.c);
      const beta = angle(i.b, i.a, i.c);
      angles = [alpha, beta, tidy(D(180).minus(alpha).minus(beta))];
      const s: Out = num('s', i.a.plus(i.b).plus(i.c).div(2));
      steps = [
        { key: 'semi', expr: '({a} + {b} + {c}) ÷ 2 = {s}', vars: { s } },
        { key: 'heron', expr: '√({s} × ({s} − {a}) × ({s} − {b}) × ({s} − {c})) = {area}', vars: { s } },
        { key: 'cosA', expr: 'cos⁻¹(({b}² + {c}² − {a}²) ÷ (2 × {b} × {c})) = {alpha}°' },
        { key: 'cosB', expr: 'cos⁻¹(({a}² + {c}² − {b}²) ÷ (2 × {a} × {c})) = {beta}°' },
        angleSteps,
      ];
    } else if (i.mode === 'sas') {
      const half = sinDeg(i.angleC.div(2));
      const diff = i.a.minus(i.b);
      // Law of cosines rewritten as (a − b)² + 4ab sin²(C/2): no cancellation for small angles
      const c = tidy(diff.times(diff).plus(i.a.times(i.b).times(4).times(half).times(half)).sqrt());
      sides = [i.a, i.b, c];
      area = tidy(i.a.times(i.b).times(sinDeg(i.angleC)).div(2));
      const x = i.b.minus(i.a.times(cos(toRadians(i.angleC)))).div(c);
      const alpha = tidy(toDegrees(acos(Decimal.max(-1, Decimal.min(1, x)))));
      angles = [alpha, tidy(D(180).minus(i.angleC).minus(alpha)), i.angleC];
      found = [num('sideC', c)];
      steps = [
        { key: 'thirdSide', expr: '√({a}² + {b}² − 2 × {a} × {b} × cos {angleC.n}°) = {sideC}' },
        { key: 'sasArea', expr: '½ × {a} × {b} × sin {angleC.n}° = {area}' },
        { key: 'cosA', expr: 'cos⁻¹(({b}² + {sideC}² − {a}²) ÷ (2 × {b} × {sideC})) = {alpha}°' },
        { key: 'rest', expr: '180° − {alpha}° − {gamma}° = {beta}°' },
      ];
    } else if (i.mode === 'asa') {
      const gamma = D(180).minus(i.angleA).minus(i.angleB);
      const sinC = sinDeg(gamma);
      const a = tidy(i.c.times(sinDeg(i.angleA)).div(sinC));
      const b = tidy(i.c.times(sinDeg(i.angleB)).div(sinC));
      sides = [a, b, i.c];
      angles = [i.angleA, i.angleB, gamma];
      area = tidy(i.c.times(i.c).times(sinDeg(i.angleA)).times(sinDeg(i.angleB)).div(sinC.times(2)));
      found = [num('sideA', a), num('sideB', b)];
      steps = [
        { ...angleSteps, expr: '180° − {angleA.n}° − {angleB.n}° = {gamma}°' },
        { key: 'sineA', expr: '{c} × sin {angleA.n}° ÷ sin {gamma}° = {sideA}' },
        { key: 'sineB', expr: '{c} × sin {angleB.n}° ÷ sin {gamma}° = {sideB}' },
        { key: 'sasArea', expr: '½ × {sideA} × {sideB} × sin {gamma}° = {area}' },
      ];
    } else {
      const c = i.legA.times(i.legA).plus(i.legB.times(i.legB)).sqrt();
      sides = [i.legA, i.legB, c];
      area = i.legA.times(i.legB).div(2);
      const alpha = tidy(toDegrees(atan(i.legA.div(i.legB))));
      angles = [alpha, tidy(D(90).minus(alpha)), D(90)];
      found = [num('sideC', c)];
      steps = [
        { key: 'hypotenuse', expr: '√({legA}² + {legB}²) = {sideC}' },
        { key: 'legs', expr: '½ × {legA} × {legB} = {area}' },
        { key: 'tanA', expr: 'tan⁻¹({legA} ÷ {legB}) = {alpha}°' },
        { key: 'acute', expr: '90° − {alpha}° = {beta}°' },
      ];
    }
    const [alpha, beta, gamma] = angles;
    return {
      main: num('area', area),
      caption: 'area',
      more: [
        ...found,
        num('alpha', alpha),
        num('beta', beta),
        num('gamma', gamma),
        num('perimeter', sides[0].plus(sides[1]).plus(sides[2])),
      ],
      steps,
      notes: angles.some((x) => x.eq(90)) ? ['rightTriangle'] : [],
    };
  },
});
