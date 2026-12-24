import { D, defineCalc, type Decimal } from '../core/index.ts';

export interface SalesTaxInput {
  mode: 'add' | 'remove';
  net: Decimal;
  gross: Decimal;
  rate: Decimal;
}

export default defineCalc<SalesTaxInput>({
  id: 'sales-tax',
  category: 'finance',
  compare: true,
  solve: (mode) => [mode === 'add' ? 'net' : 'gross', 'rate'],
  modes: ['add', 'remove'],
  fields: [
    { id: 'net', kind: 'number', default: '100', money: true, min: '0', modes: ['add'] },
    { id: 'gross', kind: 'number', default: '108', money: true, min: '0', modes: ['remove'] },
    { id: 'rate', kind: 'number', default: '8', suffix: '%', min: '0' },
  ],
  compute(i) {
    if (i.mode === 'add') {
      const tax = i.net.times(i.rate).div(100);
      return {
        main: { key: 'total', kind: 'money', v: i.net.plus(tax) },
        caption: 'add',
        more: [{ key: 'tax', kind: 'money', v: tax }],
        steps: [
          { key: 'tax', expr: '{net} × {rate.n} ÷ 100 = {tax}' },
          { key: 'total', expr: '{net} + {tax} = {total}' },
        ],
      };
    }
    const net = i.gross.times(100).div(D(100).plus(i.rate));
    return {
      main: { key: 'net', kind: 'money', v: net },
      caption: 'remove',
      more: [{ key: 'tax', kind: 'money', v: i.gross.minus(net) }],
      steps: [
        { key: 'net', expr: '{gross} ÷ (1 + {rate.n} ÷ 100) = {net}' },
        { key: 'included', expr: '{gross} − {net} = {tax}' },
      ],
    };
  },
});
