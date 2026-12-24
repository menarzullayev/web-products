import { D, type Decimal } from './decimal.ts';

export type UnitSystem = 'metric' | 'imperial';

/** Exact legal definitions (international yard and pound, US liquid and imperial gallon). `inverse`: per-unit quantities. */
const FACTORS = {
  mm: '0.001', cm: '0.01', m: '1', km: '1000', in: '0.0254', ft: '0.3048', yd: '0.9144', mi: '1609.344',
  kg: '1', g: '0.001', lb: '0.45359237', st: '6.35029318',
  'm²': '1', 'ft²': '0.09290304', 'cm²': '0.0001', 'in²': '0.00064516',
  'm³': '1', 'ft³': '0.028316846592', 'cm³': '0.000001', 'in³': '0.000016387064',
  L: '1', 'gal (US)': '3.785411784', 'gal (UK)': '4.54609',
  mo: '1', yr: '12',
} as const;
export type SimpleUnit = keyof typeof FACTORS;
export type UnitId = SimpleUnit | 'L/100km' | 'km/L' | 'mpg (US)' | 'mpg (UK)' | '/L' | '/gal (US)' | '/gal (UK)' | 'ft+in';
export interface UnitPair { metric: UnitId; imperial: UnitId }

const factor = (u: string) => D(FACTORS[(u === 'ft+in' ? 'in' : u) as SimpleUnit]);
/** Consumption: a car that uses nothing has no value in "distance per fuel", so zero is not convertible. */
export const isReciprocal = (u: UnitId | undefined) => u === 'L/100km' || u === 'km/L' || u === 'mpg (US)' || u === 'mpg (UK)';

/** Converts between two units of the same dimension. */
export function convert(v: Decimal, from: UnitId, to: UnitId): Decimal {
  if (from === to) return v;
  if (isReciprocal(from)) {
    const kmPerLitre = from === 'L/100km' ? D(100).div(v) : v.times(perLitre(from));
    return to === 'L/100km' ? D(100).div(kmPerLitre) : kmPerLitre.div(perLitre(to));
  }
  // A price per gallon is the price per litre times the litres in a gallon
  if (from[0] === '/') return v.div(factor(from.slice(1))).times(factor(to.slice(1)));
  return v.times(factor(from)).div(factor(to));
}
/** Kilometres per litre in one unit: mile / gallon, exact. */
const perLitre = (u: UnitId) => (u === 'km/L' ? D(1) : D('1.609344').div(factor(u === 'mpg (US)' ? 'gal (US)' : 'gal (UK)')));
