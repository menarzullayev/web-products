import { CalcError, D, defineCalc, type Decimal, type Result } from '../core/index.ts';

const ACTIVITY = { sedentary: '1.2', light: '1.375', moderate: '1.55', active: '1.725', very: '1.9' } as const;

const LEVELS = Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[];

export interface CalorieInput {
  sex: 'female' | 'male';
  age: Decimal;
  height: Decimal;
  weight: Decimal;
  activity: keyof typeof ACTIVITY;
}

export default defineCalc<CalorieInput>({
  id: 'calorie',
  category: 'health',
  usesUnits: true,
  fields: [
    { id: 'sex', kind: 'select', options: ['female', 'male'], default: 'female' },
    { id: 'age', kind: 'number', default: '30', integer: true, min: '18', max: '100' },
    { id: 'height', kind: 'number', default: '175', unit: { metric: 'cm', imperial: 'ft+in' }, choices: ['cm', 'm', 'ft+in'], above: '0', max: '300' },
    { id: 'weight', kind: 'number', default: '70', unit: { metric: 'kg', imperial: 'lb' }, choices: ['kg', 'lb', 'st'], above: '0', max: '700' },
    { id: 'activity', kind: 'select', options: Object.keys(ACTIVITY), default: 'light', wide: true },
  ],
  compute(i): Result {
    // Mifflin-St Jeor, 1990
    const bmr = i.weight.times(10).plus(i.height.times('6.25')).minus(i.age.times(5)).plus(i.sex === 'male' ? 5 : -161);
    // The equation turns negative for bodies far outside those it was derived from
    if (bmr.lte(0)) throw new CalcError('outOfRange');
    const factor = D(ACTIVITY[i.activity]);
    const daily = bmr.times(factor);
    // Whole units: the equation is nowhere near precise enough for decimals
    const whole = (v: Decimal) => v.toDecimalPlaces(0);
    return {
      main: { key: 'maintenance', kind: 'number', v: daily, digits: 0 },
      caption: 'maintenance',
      // Each band ends halfway to the next activity level, for this visitor's own resting energy
      scale: {
        value: daily.toNumber(),
        min: Math.round(bmr.times('1.1125').toNumber()),
        bands: LEVELS.map((key, n) => {
          const next = LEVELS[n + 1];
          const edge = next ? D(ACTIVITY[key]).plus(ACTIVITY[next]).div(2) : D('1.9875');
          return { key, to: Math.round(bmr.times(edge).toNumber()) };
        }),
      },
      more: [
        { key: 'maintenanceKj', kind: 'integer', v: whole(daily.times('4.184')) },
        { key: 'bmr', kind: 'integer', v: whole(bmr) },
        { key: 'bmrKj', kind: 'integer', v: whole(bmr.times('4.184')) },
      ],
      steps: [
        {
          key: 'bmr',
          expr: `10 × {kg} + 6.25 × {cm} − 5 × {age.n} ${i.sex === 'male' ? '+ 5' : '− 161'} = {rest}`,
          vars: { kg: { kind: 'number', v: i.weight, digits: 2 }, cm: { kind: 'number', v: i.height, digits: 2 }, rest: { kind: 'number', v: bmr, digits: 2 } },
        },
        {
          key: 'activity',
          expr: '{rest} × {factor} ≈ {maintenance}',
          vars: { rest: { kind: 'number', v: bmr, digits: 2 }, factor: { kind: 'number', v: factor } },
        },
      ],
    };
  },
});
