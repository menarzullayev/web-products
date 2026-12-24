import { formatVal, run, type CalcDef, type Prefs, type Raw } from '@wp/calc';
import type { T } from './text.ts';

export interface SentenceProps {
  def: CalcDef;
  raw: Raw;
  prefs: Prefs;
  t: T;
  onInput: (change: Raw) => void;
}
/** The same questions as the tabs, written as people ask them. A gap is the same field as in the form above. */
export function Sentences({ def, raw, prefs, t, onInput }: SentenceProps) {
  return (
    <section class="card sentences" aria-labelledby="sentences-title">
      <h2 id="sentences-title">{t('sentences')}</h2>
      {def.sentences!.map((mode) => {
        const out = run(def, { ...raw, mode }, prefs);
        return (
          <p key={mode} class="sentence" data-sentence={mode}>
            {t(`say.${mode}`)
              .split(/(\{\w+\})/)
              .map((part) => {
                const id = /^\{(\w+)\}$/.exec(part)?.[1];
                if (!id) return part;
                const value = raw[id] ?? '';
                // Not `size`: that follows the font, so the words would jump when the web font arrives
                return <input key={id} type="text" inputMode="decimal" autocomplete="off" aria-label={`${t(`mode.${mode}`)}: ${t(`field.${id}`)}`} style={{ width: `calc(${Math.max(4, value.length + 1)} * 0.65em + 28px)` }} value={value} onInput={(e) => onInput({ mode, [id]: e.currentTarget.value })} />;
              })}{' '}
            <output>{out.ok ? formatVal(out.result.main, prefs, t) : '—'}</output>
          </p>
        );
      })}
    </section>
  );
}
