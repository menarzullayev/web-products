import { rowCount, type Raw, type RowsField } from '@wp/calc';
import { FieldBox, type FieldProps } from './Fields.tsx';

export function Rows(props: FieldProps & { f: RowsField }) {
  const { f, raw, t, onInput } = props;
  const n = rowCount(f, raw);
  const remove = (at: number) => {
    const change: Raw = { [`${f.id}.n`]: String(n - 1) };
    for (let i = at; i < n; i++)
      for (const c of f.columns) change[`${f.id}.${i}.${c.id}`] = i + 1 < n ? (raw[`${f.id}.${i + 1}.${c.id}`] ?? '') : '';
    onInput(change);
  };
  return (
    <div class="rows field-wide">
      {Array.from({ length: n }, (_, i) => (
        <fieldset class="row" key={i}>
          <legend class="sr-only">{t('row', { n: String(i + 1) })}</legend>
          {f.columns.map((c) => (
            // The headings stand once; a screen reader still hears them in every row
            <FieldBox key={c.id} {...props} hidden={i > 0} f={c} name={`${f.id}.${i}.${c.id}`} label={t(`field.${c.id}`)} />
          ))}
          <button type="button" class="icon-btn row-remove" disabled={n <= f.minRows} aria-label={t('removeRow', { n: String(i + 1) })} onClick={() => remove(i)}>
            <span aria-hidden="true">×</span>
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        class="btn row-add"
        disabled={n >= f.maxRows}
        onClick={() => onInput({ [`${f.id}.n`]: String(n + 1), ...Object.fromEntries(f.columns.map((c) => [`${f.id}.${n}.${c.id}`, c.kind === 'select' ? c.default : ''])) })}
      >
        {t('addRow')}
      </button>
    </div>
  );
}
