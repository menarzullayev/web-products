import { CalcError, D, defineCalc, type Decimal } from '../core/index.ts';

export interface DiscountInput {
  mode: 'price' | 'percent' | 'original';
  price: Decimal;
  percent: Decimal;
  extra?: Decimal;
  sale: Decimal;
}

export default defineCalc<DiscountInput>({
  id: 'discount',
  category: 'finance',
  compare: true,
  solve: (mode) => ({ price: ['price', 'percent', 'extra'], percent: ['sale', 'price'], original: ['sale', 'percent'] })[mode] ?? [],
  modes: ['price', 'percent', 'original'],
  fields: [
    { id: 'price', kind: 'number', slider: [1, 500, 1], default: '80', money: true, min: '0', modes: ['price', 'percent'] },
    { id: 'sale', kind: 'number', slider: [1, 500, 1], default: '60', money: true, min: '0', modes: ['percent', 'original'] },
    { id: 'percent', kind: 'number', slider: [0, 100, 1], default: '25', suffix: '%', min: '0', max: '100', modes: ['price', 'original'] },
    { id: 'extra', kind: 'number', default: '', suffix: '%', min: '0', max: '100', optional: true, modes: ['price'] },
  ],
  validate(i): Record<string, string> | null {
    if (i.mode === 'percent' && i.sale.gt(i.price)) return { sale: 'higher' };
    // At 100% off every original price gives a sale price of zero
    if (i.mode === 'original' && i.percent.eq(100)) return { percent: 'full' };
    return null;
  },
  compute(i) {
    switch (i.mode) {
      case 'price': {
        const first = i.price.times(D(100).minus(i.percent)).div(100);
        const final = i.extra ? first.times(D(100).minus(i.extra)).div(100) : first;
        const total = i.extra ? D(100).minus(D(100).minus(i.percent).times(D(100).minus(i.extra)).div(100)) : i.percent;
        return {
          main: { key: 'final', kind: 'money', v: final },
          caption: i.extra ? 'extra' : 'price',
          more: [
            { key: 'save', kind: 'money', v: i.price.minus(final) },
            { key: 'total', kind: 'percent', v: total, digits: 2 },
          ],
          steps: [
            ...(i.extra
              ? [
                  { key: 'first', expr: '{price} × (1 − {percent.n} ÷ 100) = {first}', vars: { first: { kind: 'money' as const, v: first } } },
                  { key: 'second', expr: '{first} × (1 − {extra.n} ÷ 100) = {final}', vars: { first: { kind: 'money' as const, v: first } } },
                ]
              : [{ key: 'price', expr: '{price} × (1 − {percent.n} ÷ 100) = {final}' }]),
            { key: 'save', expr: '{price} − {final} = {save}' },
          ],
        };
      }
      case 'percent': {
        if (i.price.isZero()) throw new CalcError('divzero', 'price');
        const save = i.price.minus(i.sale);
        return {
          main: { key: 'off', kind: 'percent', v: save.div(i.price).times(100), digits: 2 },
          caption: 'percent',
          more: [{ key: 'save', kind: 'money', v: save }],
          steps: [
            { key: 'save', expr: '{price} − {sale} = {save}' },
            { key: 'off', expr: '{save} ÷ {price} × 100 = {off}' },
          ],
        };
      }
      case 'original': {
        const original = i.sale.times(100).div(D(100).minus(i.percent));
        return {
          main: { key: 'original', kind: 'money', v: original },
          caption: 'original',
          more: [{ key: 'save', kind: 'money', v: original.minus(i.sale) }],
          steps: [
            { key: 'original', expr: '{sale} ÷ (1 − {percent.n} ÷ 100) = {original}' },
            { key: 'saved', expr: '{original} − {sale} = {save}' },
          ],
        };
      }
    }
  },
});
