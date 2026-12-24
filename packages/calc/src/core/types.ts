import type { Decimal } from './decimal.ts';
import type { PlainDate } from './date.ts';
import type { UnitId, UnitPair, UnitSystem } from './units.ts';

export type Category = 'math' | 'finance' | 'health' | 'everyday';

interface FieldBase {
  /** Label key is `field.<id>`; optional hint `hint.<id>`. */
  id: string;
  /** Field only exists in these modes. */
  modes?: string[];
  /** Field only exists when this returns true (raw values, e.g. a select). */
  when?: (raw: Record<string, string>) => boolean;
  /** Empty is allowed; compute receives undefined. */
  optional?: boolean;
  /** Used instead of the id for the label key `field.<label>` and as the {name} in sentences. */
  label?: string;
  /** Shown in the closed "More" section under the main fields. */
  more?: boolean;
  /** Takes the full row on phones. */
  wide?: boolean;
}
export interface NumberField extends FieldBase {
  kind: 'number';
  /** Canonical text: point decimal, no grouping, in the METRIC unit when `unit` is set. */
  default: string;
  /** `money` fields show the currency symbol; their default is scaled per language. */
  money?: boolean;
  suffix?: string;
  /** Typed in the active unit system; compute always receives the metric unit. */
  unit?: UnitPair;
  /** Units the visitor can choose for this field alone. The first shown one comes from `unit` and the metric/imperial setting. */
  choices?: readonly UnitId[];
  /** A money field that can also be typed as a percentage of this other field. compute always receives the amount. */
  percentOf?: string;
  min?: string;
  max?: string;
  /** The value must be greater than this. */
  above?: string;
  integer?: boolean;
  /** A slider beside the typing field: from, to and step, in the same terms as `default`. A typed value may lie outside. */
  slider?: readonly [from: number, to: number, step: number];
}
/** Option label key: `opt.<id>.<option>`, or `opt.<optionLabel>.<option>`. */
export interface SelectField extends FieldBase { kind: 'select'; optionLabel?: string; options: readonly string[] | ((raw: Record<string, string>) => readonly string[]); default: string }
/** ISO date, or `today`. */
export interface DateField extends FieldBase { kind: 'date'; default: string }
/** HH:MM, 24 hours. */
export interface TimeField extends FieldBase { kind: 'time'; default: string }
export interface TextField extends FieldBase { kind: 'text'; default: string; maxLength: number }
/** Many numbers in one box. compute receives Decimal[]. */
export interface ListField extends FieldBase { kind: 'list'; default: string; minItems?: number; maxItems?: number }
/** Repeated rows. Raw keys are `<id>.<row>.<column>`; compute receives an array of objects. */
export interface RowsField extends FieldBase {
  kind: 'rows';
  columns: (NumberField | SelectField | TextField)[];
  rows: Record<string, string>[];
  minRows: number;
  maxRows: number;
}
/** Expression (Basic, Scientific, Graphing). compute receives the raw string. */
export interface ExprField extends FieldBase { kind: 'expr'; default: string }
export type Field = NumberField | SelectField | DateField | TimeField | TextField | ListField | RowsField | ExprField;

export type Span = Partial<Record<'year' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second', Decimal | number>>;

/** A value plus how to show it. Numbers keep full precision here; rounding happens only when shown. */
export type Val =
  /** `digits`: decimals shown while the setting is Auto, for results that are not meaningful beyond that. */
  | { kind: 'number' | 'integer' | 'percent' | 'money'; v: Decimal; signed?: boolean; digits?: number }
  /** `v` is in `unit.metric`, shown in the active system; or in one fixed unit. */
  | { kind: 'quantity'; v: Decimal; unit: UnitPair | UnitId; digits?: number }
  | { kind: 'date'; v: PlainDate; weekday?: boolean }
  | { kind: 'span'; v: Span }
  | { kind: 'list'; v: Decimal[] }
  /** Translated text: label key `txt.<v>`. */
  | { kind: 'text'; v: string }
  /** Shown as is: "3/4", "A+", "2 : 3". Never contains words, decimal marks or grouping. */
  | { kind: 'raw'; v: string };

/** Label key `out.<key>`; a `raw` label is not needed for the main value's caption. */
export type Out = Val & { key: string };

export interface Step {
  /** Optional sentence, label key `step.<key>`; may use the same {names} as expr. */
  key?: string;
  /** Neutral mathematics such as "{num} × {pct.n} ÷ 100 = {result}". Words are not allowed here. {x.n} is the number without its symbol. */
  expr?: string;
  /** Extra values for this step. Inputs and outputs are already available by id. */
  vars?: Record<string, Val>;
}
export interface Table {
  /** Header label key `col.<key>`. */
  /** `wide`: left out on phones, still there on wide screens, in print and in the CSV file. */
  cols: { key: string; kind: 'integer' | 'number' | 'money' | 'percent' | 'date' | 'raw'; wide?: boolean }[];
  rows: (Decimal | number | PlainDate | string)[][];
}
export interface Chart {
  type: 'line' | 'stack' | 'bar';
  /** Label key `axis.<xKey>`. */
  xKey: string;
  x: number[];
  /** Legend label key `ser.<key>`. */
  series: { key: string; values: number[] }[];
  money?: boolean;
}
export interface Result {
  main: Out;
  /** One sentence under the main value: label key `cap.<caption>`, with {fieldId} and {outKey} placeholders. */
  caption?: string;
  more?: Out[];
  steps?: Step[];
  table?: Table;
  chart?: Chart;
  /** Label keys `note.<key>`; an object fills {names} in the sentence. */
  notes?: (string | { key: string; vars: Record<string, Val> })[];
  /** Coloured scale: bands from `min`, each up to `to`. Labels `band.<key>`. The current band is always written as text. */
  scale?: { value: number; min: number; bands: { key: string; to: number }[]; /** Higher or lower bands mean a risk, so they get warning colours. */ risk?: boolean };
  /** Shares of one total, shown as a bar with a table. Labels `out.<key>`. */
  parts?: { key: string; v: Decimal }[];
}

export interface Ctx { units: UnitSystem }
export interface CalcDef<I = any> {
  id: string;
  category: Category;
  /** Mode label key: `mode.<mode>`. The first is the default. compute receives `mode`. */
  modes?: readonly string[];
  fields: readonly Field[];
  /** Checks that need more than one field. Returns field id -> error label key (`err.<key>`). */
  validate?: (input: I) => Record<string, string> | null;
  compute: (input: I, ctx: Ctx) => Result;
  /** Extra switches shown beside the calculator. */
  usesUnits?: boolean;
  /** Finance: offers a second scenario. */
  compare?: boolean;
  /** Fields that can be found from a wanted main result, per mode. */
  solve?: (mode: string) => readonly string[];
  /** The main value alone, unrounded: much faster than compute for reverse solving. */
  quick?: (input: I) => Decimal;
  /** Modes that are also offered as a sentence with gaps: label `say.<mode>`. */
  sentences?: readonly string[];
  /** Has an interface of its own instead of fields and one result. */
  view?: 'notebook' | 'graph';
  /** Values after the visitor swaps the two sides (a button beside the field labelled `from`). */
  swap?: (raw: Record<string, string>) => Record<string, string>;
  /** Solution steps start closed. */
  stepsClosed?: boolean;
}

/** Expected failure while computing: `err.<key>`. Common keys: divzero, overflow, undefined. */
export class CalcError extends Error {
  constructor(public key: string, public field?: string) {
    super(key);
  }
}
export const defineCalc = <I>(def: CalcDef<I>): CalcDef<I> => def;
