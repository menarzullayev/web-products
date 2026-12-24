import { defineCalc, type Decimal, type NumberField, type Out, type Result } from '../core/index.ts';
import { PI } from '../core/trig.ts';

const SHAPES = ['rectangle', 'square', 'triangle', 'circle', 'ellipse', 'trapezoid', 'parallelogram', 'sector'] as const;
type Shape = (typeof SHAPES)[number];

export interface AreaInput {
  shape: Shape;
  length: Decimal;
  width: Decimal;
  side: Decimal;
  base: Decimal;
  baseA: Decimal;
  baseB: Decimal;
  height: Decimal;
  radius: Decimal;
  angle: Decimal;
  axisA: Decimal;
  axisB: Decimal;
}

const dim = (id: string, value: string, ...shapes: Shape[]): NumberField => ({
  id,
  kind: 'number',
  default: value,
  unit: { metric: 'm', imperial: 'ft' },
  choices: ['mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi'],
  above: '0',
  when: (raw) => shapes.includes(raw.shape as Shape),
});
const lengthOut = (key: string, v: Decimal): Out => ({ key, kind: 'quantity', digits: 4, v, unit: { metric: 'm', imperial: 'ft' } });

export default defineCalc<AreaInput>({
  id: 'area',
  category: 'math',
  usesUnits: true,
  solve: () => ['length', 'width', 'side', 'base', 'baseA', 'baseB', 'height', 'radius', 'angle', 'axisA', 'axisB'],
  fields: [
    { id: 'shape', kind: 'select', options: SHAPES, default: 'rectangle', wide: true },
    dim('length', '5', 'rectangle'),
    dim('width', '3', 'rectangle'),
    dim('side', '4', 'square'),
    dim('base', '6', 'triangle', 'parallelogram'),
    dim('baseA', '8', 'trapezoid'),
    dim('baseB', '5', 'trapezoid'),
    dim('height', '4', 'triangle', 'trapezoid', 'parallelogram'),
    dim('radius', '3', 'circle', 'sector'),
    { id: 'angle', kind: 'number', default: '90', suffix: '°', above: '0', max: '360', when: (raw) => raw.shape === 'sector' },
    dim('axisA', '5', 'ellipse'),
    dim('axisB', '3', 'ellipse'),
  ],
  compute(i) {
    const result = (v: Decimal, expr: string, more: Out[] = [], extra: { key: string; expr: string }[] = []): Result => ({
      main: { key: 'area', kind: 'quantity', digits: 4, v, unit: { metric: 'm²', imperial: 'ft²' } },
      caption: i.shape,
      more,
      steps: [{ key: i.shape, expr }, ...extra],
    });
    switch (i.shape) {
      case 'rectangle':
        return result(
          i.length.times(i.width),
          '{length} × {width} = {area}',
          [lengthOut('perimeter', i.length.plus(i.width).times(2))],
          [{ key: 'rectanglePerimeter', expr: '2 × ({length} + {width}) = {perimeter}' }],
        );
      case 'square':
        return result(
          i.side.times(i.side),
          '({side})² = {area}',
          [lengthOut('perimeter', i.side.times(4))],
          [{ key: 'squarePerimeter', expr: '4 × {side} = {perimeter}' }],
        );
      case 'triangle':
        return result(i.base.times(i.height).div(2), '½ × {base} × {height} = {area}');
      case 'circle':
        return result(
          PI.times(i.radius).times(i.radius),
          'π × ({radius})² = {area}',
          [lengthOut('circumference', PI.times(i.radius).times(2))],
          [{ key: 'circumference', expr: '2 × π × {radius} = {circumference}' }],
        );
      case 'ellipse':
        return result(PI.times(i.axisA).times(i.axisB), 'π × {axisA} × {axisB} = {area}');
      case 'trapezoid':
        return result(i.baseA.plus(i.baseB).div(2).times(i.height), '({baseA} + {baseB}) ÷ 2 × {height} = {area}');
      case 'parallelogram':
        return result(i.base.times(i.height), '{base} × {height} = {area}');
      case 'sector':
        return result(
          PI.times(i.radius).times(i.radius).times(i.angle).div(360),
          '{angle.n}° ÷ 360° × π × ({radius})² = {area}',
          [lengthOut('arc', PI.times(i.radius).times(2).times(i.angle).div(360))],
          [{ key: 'arc', expr: '{angle.n}° ÷ 360° × 2 × π × {radius} = {arc}' }],
        );
    }
  },
});
