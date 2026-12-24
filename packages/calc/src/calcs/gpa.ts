import { CalcError, D, defineCalc, type Decimal } from '../core/index.ts';

const POINTS = { aPlus: '4', a: '4', aMinus: '3.7', bPlus: '3.3', b: '3', bMinus: '2.7', cPlus: '2.3', c: '2', cMinus: '1.7', dPlus: '1.3', d: '1', dMinus: '0.7', f: '0' } as const;

export interface GpaInput {
  courses: { name: string; grade: keyof typeof POINTS; credits: Decimal }[];
  prevGpa?: Decimal;
  prevCredits?: Decimal;
}

export default defineCalc<GpaInput>({
  id: 'gpa',
  category: 'everyday',
  fields: [
    {
      id: 'courses', kind: 'rows', minRows: 1, maxRows: 30,
      columns: [
        { id: 'name', kind: 'text', default: '', maxLength: 40, optional: true },
        { id: 'grade', kind: 'select', options: Object.keys(POINTS), default: 'a' },
        { id: 'credits', kind: 'number', default: '', min: '0' },
      ],
      rows: [{ grade: 'a', credits: '3' }, { grade: 'bPlus', credits: '4' }, { grade: 'aMinus', credits: '3' }],
    },
    { id: 'prevGpa', kind: 'number', default: '', min: '0', max: '5', optional: true, more: true },
    { id: 'prevCredits', kind: 'number', default: '', min: '0', optional: true, more: true },
  ],
  validate(i): Record<string, string> | null {
    if (i.prevGpa && !i.prevCredits) return { prevCredits: 'both' };
    if (i.prevCredits && !i.prevGpa) return { prevGpa: 'both' };
    return null;
  },
  compute(i) {
    let credits = D(0);
    let points = D(0);
    for (const c of i.courses) {
      credits = credits.plus(c.credits);
      points = points.plus(c.credits.times(POINTS[c.grade]));
    }
    if (credits.isZero()) throw new CalcError('divzero');
    const prev = i.prevGpa && i.prevCredits;
    const cumulative = prev ? i.prevGpa!.times(i.prevCredits!).plus(points).div(i.prevCredits!.plus(credits)) : undefined;
    return {
      main: { key: 'gpa', kind: 'number', v: points.div(credits), digits: 2 },
      more: [
        { key: 'credits', kind: 'number', v: credits },
        { key: 'points', kind: 'number', v: points },
        ...(cumulative ? [{ key: 'cumulative', kind: 'number' as const, v: cumulative, digits: 2 }] : []),
      ],
      scale: {
        value: points.div(credits).toNumber(),
        min: 0,
        bands: [
          { key: 'f', to: 1 },
          { key: 'd', to: 2 },
          { key: 'c', to: 3 },
          { key: 'b', to: 3.7 },
          { key: 'a', to: 4 },
        ],
      },
      steps: [
        { key: 'points' },
        { key: 'gpa', expr: '{points} ÷ {credits} = {gpa}' },
        ...(cumulative ? [{ key: 'cumulative', expr: '({prevGpa} × {prevCredits} + {points}) ÷ ({prevCredits} + {credits}) = {cumulative}' }] : []),
      ],
    };
  },
});
