import { defineCalc, type Decimal, type Out, type Result } from '../core/index.ts';

export interface BmiInput {
  height: Decimal;
  weight: Decimal;
  age: Decimal;
}

const KG = { metric: 'kg', imperial: 'lb' } as const;
// WHO adult classes: each name applies below its upper bound
const category = (bmi: Decimal): Out => {
  const key = 'category';
  if (bmi.lt('18.5')) return { key, kind: 'text', v: 'underweight' };
  if (bmi.lt(25)) return { key, kind: 'text', v: 'normal' };
  if (bmi.lt(30)) return { key, kind: 'text', v: 'overweight' };
  if (bmi.lt(35)) return { key, kind: 'text', v: 'obesity1' };
  if (bmi.lt(40)) return { key, kind: 'text', v: 'obesity2' };
  return { key, kind: 'text', v: 'obesity3' };
};

export default defineCalc<BmiInput>({
  id: 'bmi',
  category: 'health',
  usesUnits: true,
  fields: [
    { id: 'height', kind: 'number', slider: [100, 220, 1], default: '175', unit: { metric: 'cm', imperial: 'ft+in' }, choices: ['cm', 'm', 'ft+in'], above: '0', max: '300' },
    { id: 'weight', kind: 'number', slider: [30, 180, 0.5], default: '70', unit: KG, choices: ['kg', 'lb', 'st'], above: '0', max: '700' },
    { id: 'age', kind: 'number', slider: [2, 100, 1], default: '30', integer: true, min: '2', max: '120' },
  ],
  compute(i) {
    const m = i.height.div(100);
    const square = m.times(m);
    const bmi = i.weight.div(square);
    const result: Result = {
      main: { key: 'bmi', kind: 'number', v: bmi, digits: 2 },
      caption: 'bmi',
      steps: [
        {
          key: 'bmi',
          expr: '{kg} ÷ {m}² = {bmi}',
          vars: { kg: { kind: 'number', v: i.weight, digits: 2 }, m: { kind: 'number', v: m, digits: 4 } },
        },
      ],
    };
    if (i.age.lt(20)) return { ...result, notes: ['under20'] };
    return {
      ...result,
      scale: {
        value: bmi.toNumber(),
        min: 15,
        risk: true,
        bands: [
          { key: 'underweight', to: 18.5 },
          { key: 'normal', to: 25 },
          { key: 'overweight', to: 30 },
          { key: 'obesity1', to: 35 },
          { key: 'obesity2', to: 40 },
          { key: 'obesity3', to: 45 },
        ],
      },
      more: [
        category(bmi),
        { key: 'rangeLow', kind: 'quantity', v: square.times('18.5'), unit: KG, digits: 1 },
        { key: 'rangeHigh', kind: 'quantity', v: square.times(25), unit: KG, digits: 1 },
      ],
    };
  },
});
