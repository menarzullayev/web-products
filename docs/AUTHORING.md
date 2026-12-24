# How to add a calculator

Copy the reference: `packages/calc/src/calcs/percentage.ts`, `packages/calc/test/percentage.test.ts`, `apps/sunnycalculator/src/content/percentage/en.json`. Read `packages/calc/src/core/types.ts` first: every field kind, value kind and label key is documented there.

A calculator is four files. The shared interface renders everything; a calculator never contains markup.

| File | Holds |
|---|---|
| `packages/calc/src/calcs/<id>.ts` | `export default defineCalc<XInput>({...})`: typed input, fields, `validate`, `compute` |
| `packages/calc/test/<id>.test.ts` | formulas against independent values, edge cases, invalid input |
| `packages/calc/examples/<id>.json` | formula source with a link that was really opened, date, and at least 3 examples worked out without our code |
| `apps/sunnycalculator/src/content/<id>/<lang>.json` | all text of the page in one language |

## Formula file

- Arithmetic only with `Decimal` (`D('0.1')`), never with JavaScript numbers, except counters and days. Never round inside a formula, except money schedules that are defined in cents. Rounding for display is done by the interface.
- `Decimal` here has no trigonometry. Use `core/trig.ts` (`sin`, `cos`, `atan`, `asin`, `acos`, `PI`, `toRadians`, `toDegrees`).
- `compute` receives parsed values: number fields are `Decimal`, always in the metric unit; optional empty fields are `undefined`; dates are `PlainDate`; lists are `Decimal[]`; rows are arrays of objects.
- Simple limits go into the field (`min`, `max`, `above`, `integer`). Checks between fields go into `validate`, which returns `{ fieldId: 'errorKey' }`. A failure found while computing is `throw new CalcError('key', 'fieldId')`.
- Existing error keys: number, integer, positive, negative, above, min, max, overflow, divzero, undefined, date, time, list, fewItems, manyItems. A new key needs the label `err.<key>`.
- `main` is the one answer people came for. Put the rest in `more` (at most about 6). Give a `caption`.
- `steps`: `expr` is pure mathematics in symbols with `{fieldId}`, `{outKey}`; `{x.n}` is the plain number without `%` or currency. Words belong in `key` -> label `step.<key>`. For values that are not a field or an output, use `vars`.
- Notes that must be shown for special inputs go into `notes`.
- Default inputs give a realistic result. Money defaults are in dollars and are scaled for other currencies, so formulas must stay proportional (no fixed amounts inside a formula).
- No comments that repeat the code; one line where the reason is not visible.

- `solve` lists the fields that can be found from a wanted result; add `quick` when `compute` is slow. `choices` offers units for one field, `percentOf` allows a percentage of an earlier field, `more` puts a field into the closed section.
- `scale` and `parts` in the result draw the coloured scale and the breakdown. Both always come with text.
- `view: 'notebook' | 'graph'` replaces the whole form; only Scientific and Graphing use it.

## Tests

- Use `calc`, `errors`, `val`, `near` from `test/helpers.ts`. `raw` values are what a visitor types.
- Every formula has at least two expected values from an independent source: a published worked example, a standard, or a check by a different method. Name the source in a comment. Never copy the output of the code into the test.
- Every rule for this calculator in the table "Required behaviour in edge cases" of the design has a test.
- Run: `cd packages/calc && npx vitest run test/<id>.test.ts` and `npx tsc -p .`

## English text

- Plain, short, specific sentences for an international reader. Explain the idea, do not advertise. No filler, no "simply", no exclamation marks. Pages must not repeat each other's sentences.
- `title` up to 65 characters, `description` 80 to 170, `name` up to 28, `tag` up to 48.
- `labels`: every key the calculator can show. Keys: `mode.`, `field.`, `hint.` (optional), `opt.<field>.<option>`, `out.`, `cap.`, `step.`, `txt.`, `note.`, `err.`, `col.`, `axis.`, `ser.`, `band.<key>` (scale), `say.<mode>` (question with gaps), `note.scale` (optional).
- `search`: at least 3 words people type to find the page. The main value may have `out.<key>`; without it the word "Result" is shown.
- Labels say what is typed and read, for example "Loan amount", not "P".
- `how.tex`: formulas in KaTeX, symbols only, no words (they are shared by all languages). `how.text` explains every symbol.
- `example.text`: the worked example uses the default inputs and `{names}`; the numbers are computed by the build. Use `example.values` for other inputs.
- Numbers with a decimal mark or four or more digits in `lede`, `description`, `how`, `example` and `faq` are written `[[1234.5]]`; amounts of money `[[$20000]]`. They are formatted, and money is scaled, for each language. Shorter whole numbers may be plain, but use `[[ ]]` when they are part of a calculation. Check every calculation in the text by hand.
- `faq`: 4 or 5 questions that people really ask about this topic, with correct, direct answers.
- Run: `cd apps/sunnycalculator && npx vitest run -t <id>`
