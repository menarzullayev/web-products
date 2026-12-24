import { defineCalc, type Decimal, type NumberField, type Step } from '../core/index.ts';
import { PI } from '../core/trig.ts';

const SHAPES = ['box', 'cube', 'cylinder', 'cone', 'sphere', 'pyramid', 'capsule'] as const;
type Shape = (typeof SHAPES)[number];

export interface VolumeInput {
  shape: Shape;
  length: Decimal;
  width: Decimal;
  side: Decimal;
  radius: Decimal;
  height: Decimal;
  middle: Decimal;
}

const dim = (id: string, value: string, ...shapes: Shape[]): NumberField => ({
  id,
  kind: 'number',
  default: value,
  unit: { metric: 'cm', imperial: 'in' },
  choices: ['mm', 'cm', 'm', 'in', 'ft'],
  above: '0',
  when: (raw) => shapes.includes(raw.shape as Shape),
});

export default defineCalc<VolumeInput>({
  id: 'volume',
  category: 'math',
  usesUnits: true,
  solve: () => ['length', 'width', 'side', 'radius', 'height', 'middle'],
  fields: [
    { id: 'shape', kind: 'select', options: SHAPES, default: 'box', wide: true },
    dim('length', '40', 'box', 'pyramid'),
    dim('width', '30', 'box', 'pyramid'),
    dim('side', '20', 'cube'),
    dim('radius', '10', 'cylinder', 'cone', 'sphere', 'capsule'),
    dim('height', '25', 'box', 'cylinder', 'cone', 'pyramid'),
    dim('middle', '30', 'capsule'),
  ],
  compute(i) {
    const { length: l, width: w, side: a, radius: r, height: h, middle: m } = i;
    let volume: Decimal;
    let surface: Decimal;
    let expr: [string, string];
    switch (i.shape) {
      case 'box':
        volume = l.times(w).times(h);
        surface = l.times(w).plus(l.times(h)).plus(w.times(h)).times(2);
        expr = ['{length} × {width} × {height}', '2 × ({length} × {width} + {length} × {height} + {width} × {height})'];
        break;
      case 'cube':
        volume = a.pow(3);
        surface = a.times(a).times(6);
        expr = ['({side})³', '6 × ({side})²'];
        break;
      case 'cylinder':
        volume = PI.times(r).times(r).times(h);
        surface = PI.times(2).times(r).times(r.plus(h));
        expr = ['π × ({radius})² × {height}', '2 × π × {radius} × ({radius} + {height})'];
        break;
      case 'cone':
        volume = PI.times(r).times(r).times(h).div(3);
        surface = PI.times(r).times(r.plus(r.times(r).plus(h.times(h)).sqrt()));
        expr = ['⅓ × π × ({radius})² × {height}', 'π × {radius} × ({radius} + √(({radius})² + ({height})²))'];
        break;
      case 'sphere':
        volume = PI.times(r.pow(3)).times(4).div(3);
        surface = PI.times(r).times(r).times(4);
        expr = ['4 ÷ 3 × π × ({radius})³', '4 × π × ({radius})²'];
        break;
      case 'pyramid': {
        volume = l.times(w).times(h).div(3);
        const slant = (half: Decimal) => half.times(half).plus(h.times(h)).sqrt();
        surface = l.times(w).plus(l.times(slant(w.div(2)))).plus(w.times(slant(l.div(2))));
        expr = [
          '⅓ × {length} × {width} × {height}',
          '{length} × {width} + {length} × √(({width} ÷ 2)² + ({height})²) + {width} × √(({length} ÷ 2)² + ({height})²)',
        ];
        break;
      }
      case 'capsule':
        volume = PI.times(r).times(r).times(r.times(4).div(3).plus(m));
        surface = PI.times(2).times(r).times(r.times(2).plus(m));
        expr = ['π × ({radius})² × (4 ÷ 3 × {radius} + {middle})', '2 × π × {radius} × (2 × {radius} + {middle})'];
        break;
    }
    const steps: Step[] = [
      { key: i.shape, expr: `${expr[0]} = {volume}` },
      { key: 'surface', expr: `${expr[1]} = {surface}` },
      { key: 'capacity' },
    ];
    return {
      main: { key: 'volume', kind: 'quantity', digits: 4, v: volume, unit: { metric: 'cm³', imperial: 'in³' } },
      caption: i.shape,
      more: [
        { key: 'capacity', kind: 'quantity', digits: 4, v: volume.div(1000), unit: { metric: 'L', imperial: 'gal (US)' } },
        { key: 'surface', kind: 'quantity', digits: 4, v: surface, unit: { metric: 'cm²', imperial: 'in²' } },
      ],
      steps,
    };
  },
});
