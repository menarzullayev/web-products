import DecimalBase from 'decimal.js';

/** Own clone, so the precision never depends on another module. */
export const Decimal = DecimalBase.clone({ precision: 40, toExpNeg: -30, toExpPos: 40 });
export type Decimal = DecimalBase;
export const D = (v: string | number | Decimal): Decimal => new Decimal(v);
