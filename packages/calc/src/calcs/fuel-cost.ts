import { D, defineCalc, type Decimal, type Step } from '../core/index.ts';

export interface FuelCostInput {
  trip: 'oneWay' | 'return';
  distance: Decimal;
  consumption: Decimal;
  price: Decimal;
  people: Decimal;
}

export default defineCalc<FuelCostInput>({
  id: 'fuel-cost',
  category: 'everyday',
  usesUnits: true,
  solve: () => ['distance', 'price', 'consumption'],
  fields: [
    { id: 'trip', kind: 'select', options: ['oneWay', 'return'], default: 'oneWay', wide: true },
    { id: 'distance', kind: 'number', default: '300', unit: { metric: 'km', imperial: 'mi' }, choices: ['km', 'mi'], min: '0' },
    { id: 'consumption', kind: 'number', wide: true, default: '7.5', unit: { metric: 'L/100km', imperial: 'mpg (US)' }, choices: ['L/100km', 'km/L', 'mpg (US)', 'mpg (UK)'], above: '0' },
    { id: 'price', kind: 'number', wide: true, default: '1.2', money: true, unit: { metric: '/L', imperial: '/gal (US)' }, choices: ['/L', '/gal (US)', '/gal (UK)'], min: '0' },
    { id: 'people', kind: 'number', default: '1', integer: true, min: '1', max: '100' },
  ],
  compute(i, { units }) {
    const total = i.trip === 'return' ? i.distance.times(2) : i.distance;
    const fuel = total.times(i.consumption).div(D(100));
    const cost = fuel.times(i.price);
    const perPerson = i.people.gt(1) ? cost.div(i.people) : undefined;
    const totalOut = { kind: 'quantity' as const, digits: 2, v: total, unit: { metric: 'km', imperial: 'mi' } as const };
    const pump = { kind: 'quantity' as const, v: i.price, unit: { metric: '/L', imperial: '/gal (US)' } as const };
    const steps: Step[] = [
      ...(i.trip === 'return' ? [{ key: 'return', expr: '{distance} × 2 = {total}', vars: { total: totalOut } }] : []),
      // mpg is distance per gallon, so it divides where L/100km multiplies
      { key: units === 'imperial' ? 'fuelMpg' : 'fuelMetric', expr: units === 'imperial' ? '{total} ÷ {consumption} = {fuel}' : '{total} × {consumption} = {fuel}', vars: { total: totalOut } },
      { key: 'cost', expr: '{fuel} × {pump} = {cost}', vars: { pump } },
      ...(perPerson ? [{ key: 'perPerson', expr: '{cost} ÷ {people} = {perPerson}' }] : []),
    ];
    return {
      main: { key: 'cost', kind: 'money', v: cost },
      caption: i.trip,
      more: [
        { key: 'fuel', kind: 'quantity', digits: 2, v: fuel, unit: { metric: 'L', imperial: 'gal (US)' } },
        ...(perPerson ? [{ key: 'perPerson', kind: 'money' as const, v: perPerson }] : []),
      ],
      steps,
    };
  },
});
