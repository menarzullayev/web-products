import { CalcError, D, defineCalc, type Decimal, type Field } from '../core/index.ts';

// Size of one unit in the base unit of its type, all exact legal or SI definitions.
const UNITS: Record<string, Record<string, string | Decimal>> = {
  length: { um: '0.000001', mm: '0.001', cm: '0.01', m: '1', km: '1000', in: '0.0254', ft: '0.3048', yd: '0.9144', mi: '1609.344', nmi: '1852' },
  mass: { mg: '0.000001', g: '0.001', kg: '1', t: '1000', oz: '0.028349523125', lb: '0.45359237', st: '6.35029318', tonUS: '907.18474', tonUK: '1016.0469088' },
  temperature: { c: '1', f: '1', k: '1' },
  volume: {
    ml: '0.001', l: '1', m3: '1000', in3: '0.016387064', ft3: '28.316846592',
    tspUS: '0.00492892159375', tbspUS: '0.01478676478125', flozUS: '0.0295735295625', cupUS: '0.2365882365', ptUS: '0.473176473', galUS: '3.785411784',
    flozUK: '0.0284130625', ptUK: '0.56826125', galUK: '4.54609',
  },
  area: { mm2: '0.000001', cm2: '0.0001', m2: '1', ha: '10000', km2: '1000000', in2: '0.00064516', ft2: '0.09290304', yd2: '0.83612736', ac: '4046.8564224', mi2: '2589988.110336' },
  // Base km/h, so that every factor is a finite decimal
  speed: { kmh: '1', mps: '3.6', kms: '3600', mph: '1.609344', fps: '1.09728', knot: '1.852' },
  time: { us: '0.000001', ms: '0.001', s: '1', min: '60', h: '3600', day: '86400', week: '604800', year: '31557600' },
  data: { bit: '0.125', byte: '1', kB: '1000', MB: '1000000', GB: '1000000000', TB: '1000000000000', KiB: '1024', MiB: '1048576', GiB: '1073741824', TiB: '1099511627776' },
  pressure: {
    pa: '1', hpa: '100', kpa: '1000', mpa: '1000000', bar: '100000', atm: '101325', mmhg: '133.322387415', inhg: '3386.388640341',
    psi: D('0.45359237').times('9.80665').div('0.00064516'),
  },
  energy: { j: '1', kj: '1000', mj: '1000000', cal: '4.184', kcal: '4184', wh: '3600', kwh: '3600000', btu: '1055.05585262', ftlb: '1.3558179483314004', ev: '1.602176634e-19' },
};
const DEFAULT: Record<string, [string, string]> = {
  length: ['m', 'ft'], mass: ['kg', 'lb'], temperature: ['c', 'f'], volume: ['l', 'galUS'], area: ['m2', 'ft2'],
  speed: ['kmh', 'mph'], time: ['h', 'min'], data: ['GB', 'GiB'], pressure: ['bar', 'psi'], energy: ['kcal', 'kj'],
};
export const UNIT_TYPES = Object.keys(UNITS);
export const unitsOf = (type: string) => Object.keys(UNITS[type]!);

const ABSOLUTE_ZERO = D('-273.15');
const toCelsius = (v: Decimal, unit: string) => (unit === 'f' ? v.minus(32).times(5).div(9) : unit === 'k' ? v.plus(ABSOLUTE_ZERO) : v);
const fromCelsius = (c: Decimal, unit: string) => (unit === 'f' ? c.times(9).div(5).plus(32) : unit === 'k' ? c.minus(ABSOLUTE_ZERO) : c);
const TO_C: Record<string, string> = { f: '({value} − 32) × 5 ÷ 9 = {celsius}', k: '{value} − 273.15 = {celsius}' };
const FROM_C: Record<string, string> = { c: '{result}', f: '{celsius} × 9 ÷ 5 + 32 = {result}', k: '{celsius} + 273.15 = {result}' };

type ConverterInput = { type: string; value: Decimal } & Record<string, string>;

export default defineCalc<ConverterInput>({
  id: 'unit-converter',
  category: 'math',
  // Only the units change places; the number stays as typed
  swap: ({ type, ...raw }) => ({ [`${type}From`]: raw[`${type}To`]!, [`${type}To`]: raw[`${type}From`]! }),
  fields: [
    { id: 'type', kind: 'select', options: UNIT_TYPES, default: 'length', wide: true },
    { id: 'value', kind: 'number', default: '100', wide: true },
    ...UNIT_TYPES.flatMap((type): Field[] =>
      (['From', 'To'] as const).map((end, i) => ({
        id: `${type}${end}`, label: end.toLowerCase(), optionLabel: type, kind: 'select', options: unitsOf(type), default: DEFAULT[type]![i]!, when: (raw) => raw.type === type,
      })),
    ),
  ],
  compute(i) {
    const { type, value } = i;
    const from = i[`${type}From`]!;
    const to = i[`${type}To`]!;
    if (type === 'temperature') {
      const c = toCelsius(value, from);
      if (c.lt(ABSOLUTE_ZERO)) throw new CalcError('absoluteZero', 'value');
      const celsius = { celsius: { kind: 'number' as const, v: c } };
      return {
        main: { key: 'result', kind: 'number', v: from === to ? value : fromCelsius(c, to) },
        caption: 'convert',
        steps: from === to ? [] : [
          ...(from === 'c' ? [] : [{ key: 'toCelsius', expr: TO_C[from]!, vars: celsius }]),
          ...(to === 'c' ? [] : [{ key: 'fromCelsius', expr: from === 'c' ? FROM_C[to]!.replace('{celsius}', '{value}') : FROM_C[to]!, vars: celsius }]),
        ],
      };
    }
    if (value.isNegative() && !value.isZero()) throw new CalcError('negative', 'value');
    const a = D(UNITS[type]![from]!);
    const b = D(UNITS[type]![to]!);
    const one = a.div(b);
    const result = value.times(a).div(b);
    return {
      main: { key: 'result', kind: 'number', v: result },
      caption: 'convert',
      more: [{ key: 'one', kind: 'number', v: one }],
      steps: [{ key: 'factor', expr: '{value} × {one} = {result}' }],
    };
  },
});
