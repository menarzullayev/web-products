import { CalcError, D, defineCalc, type Decimal, type Out } from '../core/index.ts';

export interface MarginInput {
  mode: 'margin' | 'price' | 'markup';
  cost: Decimal;
  price: Decimal;
  margin: Decimal;
  markup: Decimal;
}

export default defineCalc<MarginInput>({
  id: 'margin',
  category: 'finance',
  compare: true,
  solve: (mode) => ({ margin: ['price', 'cost'], price: ['cost', 'margin'], markup: ['cost', 'markup'] })[mode] ?? [],
  modes: ['margin', 'price', 'markup'],
  fields: [
    { id: 'cost', kind: 'number', slider: [1, 500, 1], default: '60', money: true, min: '0' },
    { id: 'price', kind: 'number', slider: [1, 1000, 1], default: '100', money: true, min: '0', modes: ['margin'] },
    { id: 'margin', kind: 'number', slider: [0, 95, 1], default: '40', suffix: '%', modes: ['price'] },
    { id: 'markup', kind: 'number', slider: [0, 300, 1], default: '50', suffix: '%', min: '-100', modes: ['markup'] },
  ],
  validate(i): Record<string, string> | null {
    return i.mode === 'price' && i.margin.gte(100) ? { margin: 'marginMax' } : null;
  },
  compute(i) {
    if (i.mode === 'margin' && i.price.isZero()) throw new CalcError('divzero', 'price');
    const price =
      i.mode === 'margin' ? i.price
      : i.mode === 'price' ? i.cost.times(100).div(D(100).minus(i.margin))
      : i.cost.times(D(100).plus(i.markup)).div(100);
    const profit = price.minus(i.cost);
    const notes = profit.isNegative() && !profit.isZero() ? ['loss'] : [];
    const money: Out = { key: 'profit', kind: 'money', v: profit };
    const profitStep = { key: 'profit', expr: '{price} − {cost} = {profit}' };

    if (i.mode === 'markup') {
      const more: Out[] = [money];
      const steps = [{ key: 'fromMarkup', expr: '{cost} × (1 + {markup.n} ÷ 100) = {price}' }, profitStep];
      if (price.isZero()) notes.push('noMargin');
      else {
        more.push({ key: 'margin', kind: 'percent', v: profit.div(price).times(100), digits: 2 });
        steps.push({ key: 'margin', expr: '{profit} ÷ {price} × 100 = {margin}' });
      }
      return { main: { key: 'price', kind: 'money', v: price }, caption: 'markup', more, steps, notes };
    }

    const more: Out[] = [money];
    const steps =
      i.mode === 'margin'
        ? [profitStep, { key: 'margin', expr: '{profit} ÷ {price} × 100 = {margin}' }]
        : [{ key: 'fromMargin', expr: '{cost} ÷ (1 − {margin.n} ÷ 100) = {price}' }, profitStep];
    if (i.cost.isZero()) notes.push('noMarkup');
    else {
      more.push({ key: 'markup', kind: 'percent', v: profit.div(i.cost).times(100), digits: 2 });
      steps.push({ key: 'markup', expr: '{profit} ÷ {cost} × 100 = {markup}' });
    }
    return {
      main:
        i.mode === 'margin'
          ? { key: 'margin', kind: 'percent', v: profit.div(price).times(100), digits: 2 }
          : { key: 'price', kind: 'money', v: price },
      caption: i.mode,
      more,
      steps,
      notes,
    };
  },
});
