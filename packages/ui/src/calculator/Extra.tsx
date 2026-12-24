import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { changeUnit, D, Decimal, formatMoney, formatNumber, formatVal, reformat, run, switchUnits, type Chart as ChartData, type Out, type Prefs, type Raw, type Table as TableData, type Val } from '@wp/calc';
import type { ExtraProps } from './Calculator.tsx';
import { Fields } from './Fields.tsx';
import { Reverse } from './Reverse.tsx';
import type { T } from './text.ts';

export function Extra(p: ExtraProps) {
  const { result, def, t, prefs } = p;
  return (
    <>
      {result.scale && <Scale scale={result.scale} prefs={prefs} t={t} shown={formatVal(result.main, prefs, t)} />}
      {result.parts && <Parts parts={result.parts} prefs={prefs} t={t} />}
      {def.solve && Decimal.isDecimal(result.main.v) && <Reverse {...p} />}
      {result.chart && <Chart data={result.chart} prefs={prefs} t={t} />}
      {result.table && <Table data={result.table} prefs={prefs} t={t} />}
    </>
  );
}

/** The same colours in every theme; the meaning is in the text, so colour is only a help. */
const BANDS = ['#4f8fd6', '#3fa66b', '#d9a21b', '#e07b39', '#cf4b4b', '#8e4fb3'];
function Scale({ scale, prefs, t, shown }: { scale: NonNullable<ExtraProps['result']['scale']>; prefs: Prefs; t: T; shown: string }) {
  const { min, bands, value } = scale;
  const max = bands.at(-1)!.to;
  const at = (v: number) => (Math.min(Math.max(v, min), max) - min) / (max - min) * 100;
  const now = bands.find((b) => value < b.to) ?? bands.at(-1)!;
  const n = (v: number) => formatNumber(D(v), { ...prefs, decimals: 'auto' });
  // Traffic-light colours only where a band means risk; elsewhere shades of one colour
  const colour = (i: number) => (scale.risk ? BANDS[i % BANDS.length] : `color-mix(in srgb, var(--link) ${20 + (80 * i) / (bands.length - 1)}%, var(--surface))`);
  const range = (i: number) => (i === 0 ? `< ${n(bands[0]!.to)}` : i === bands.length - 1 ? `≥ ${n(bands[i - 1]!.to)}` : `${n(bands[i - 1]!.to)}–${n(bands[i]!.to)}`);
  const note = t('note.scale');
  return (
    <section class="card scale">
      <h2>{t('scale')}</h2>
      <p class="scale-now">{t('scaleNow', { value: shown, band: t(`band.${now.key}`) })}</p>
      <div class="scale-bar" aria-hidden="true">
        {bands.map((b, i) => <i key={b.key} style={{ flexGrow: b.to - (bands[i - 1]?.to ?? min), background: colour(i) }} />)}
        <b style={{ left: `${at(value)}%` }} />
      </div>
      <ul class="legend">
        {bands.map((b, i) => (
          <li key={b.key} aria-current={b === now ? 'true' : undefined}>
            <i style={{ background: colour(i) }} />
            {t(`band.${b.key}`)}: {range(i)}
          </li>
        ))}
      </ul>
      {!note.startsWith('⟦') && <p class="field-hint">{note}</p>}
    </section>
  );
}

function Parts({ parts, prefs, t }: { parts: NonNullable<ExtraProps['result']['parts']>; prefs: Prefs; t: T }) {
  const total = parts.reduce((s, p) => s.plus(p.v), D(0));
  const share = (v: Decimal) => v.times(100).div(total);
  return (
    <section class="card parts">
      <h2>{t('breakdown')}</h2>
      <div class="scale-bar" aria-hidden="true">
        {parts.map((p, i) => <i key={p.key} style={{ flexGrow: share(p.v).toNumber(), background: BANDS[i % BANDS.length] }} />)}
      </div>
      <table>
        <tbody>
          {parts.map((p, i) => (
            <tr key={p.key}>
              <th scope="row"><i style={{ background: BANDS[i % BANDS.length] }} />{t(`out.${p.key}`)}</th>
              <td>{formatMoney(p.v, prefs)}</td>
              <td>{formatVal({ kind: 'percent', v: share(p.v), digits: 1 }, prefs, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// Distinguishable without colour too: dash pattern for lines, order and gaps for areas
const COLOURS = ['var(--link)', 'color-mix(in srgb, var(--link) 45%, var(--surface))', 'var(--muted)'];
const DASH = ['', '7 5', '2 5'];

/** Follows `target` for a quarter of a second. A different number of points is first read off the old line. */
function useFollow(target: number[][]): number[][] {
  const [shown, setShown] = useState(target);
  const now = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const from = target.map((line, k) => {
      const old = now.current[k] ?? line;
      return line.map((_, i) => {
        const at = line.length < 2 ? 0 : (i / (line.length - 1)) * (old.length - 1);
        const low = old[Math.floor(at)]!;
        return low + ((old[Math.ceil(at)] ?? low) - low) * (at % 1);
      });
    });
    const still = document.documentElement.dataset.motion === 'reduced' || JSON.stringify(now.current) === key;
    let frame = 0;
    const start = performance.now();
    const step = (time: number) => {
      const share = still ? 1 : Math.min(1, Math.max(0, (time - start) / 260));
      const eased = 1 - (1 - share) ** 3;
      now.current = share === 1 ? target : target.map((line, k) => line.map((v, i) => from[k]![i]! + (v - from[k]![i]!) * eased));
      setShown(now.current);
      if (share < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  // Between a change and its first frame the old line may have another number of points
  return shown.length === target.length && shown.every((l, k) => l.length === target[k]!.length) ? shown : target;
}

function Chart({ data, prefs, t }: { data: ChartData; prefs: Prefs; t: T }) {
  const W = 340;
  const H = 210;
  const [left, right, top, bottom] = [8, 8, 20, 26];
  const n = data.x.length;
  const sums = data.x.map((_, i) => data.series.reduce((s, x) => s + x.values[i]!, 0));
  const max = Math.max(...(data.type === 'stack' ? sums : data.series.flatMap((s) => s.values)), 0) || 1;
  const px = (i: number) => left + (n < 2 ? 0 : (i / (n - 1)) * (W - left - right));
  const py = (v: number) => H - bottom - (v / max) * (H - top - bottom);
  // Heights as shares of the largest value, so a new scale moves the line smoothly too
  const lines = useFollow(data.series.map((s) => s.values.map((v) => v / max))).map((l) => l.map((v) => v * max));
  const amount = (v: number) => (data.money ? formatMoney(D(v), { ...prefs, decimals: '0' }) : formatNumber(D(v), prefs));
  let floor = data.x.map(() => 0);
  const shapes = data.series.map((s, k) => {
    if (data.type === 'bar') {
      const w = (W - left - right) / n;
      return lines[k]!.map((v, i) => <rect key={i} x={left + i * w + w * 0.15 + (k * w * 0.7) / data.series.length} width={(w * 0.7) / data.series.length} y={py(v)} height={H - bottom - py(v)} fill={COLOURS[k]} />);
    }
    if (data.type === 'line') return <path key={s.key} d={`M${lines[k]!.map((v, i) => `${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join('L')}`} fill="none" stroke={COLOURS[k]} stroke-width="3" stroke-dasharray={DASH[k]} />;
    const low = floor;
    floor = floor.map((f, i) => f + lines[k]![i]!);
    const line = (v: number[]) => v.map((y, i) => `${px(i).toFixed(1)} ${py(y).toFixed(1)}`);
    return <path key={s.key} d={`M${line(floor).join('L')}L${line(low).reverse().join('L')}Z`} fill={COLOURS[k]} />;
  });
  const last = (s: ChartData['series'][number]) => amount(s.values[n - 1]!);
  const barLabels = data.type === 'bar';
  return (
    <section class="card chart">
      <h2>{t('chart')}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.series.map((s) => `${t(`ser.${s.key}`)}: ${last(s)}`).join('; ')}>
        {[0, 0.5, 1].map((g) => (
          <g key={g}>
            <line class="grid-line" x1={left} x2={W - right} y1={py(g * max)} y2={py(g * max)} />
            {g > 0 && <text x={left} y={py(g * max) - 4}>{amount(g * max)}</text>}
          </g>
        ))}
        {shapes}
        {barLabels
          ? data.x.map((x, i) => <text key={x} x={left + (i + 0.5) * ((W - left - right) / n)} y={H - 8} text-anchor="middle">{x}</text>)
          : [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i).map((i, k, a) => (
              <text key={i} x={px(i)} y={H - 8} text-anchor={k === 0 ? 'start' : k === a.length - 1 ? 'end' : 'middle'}>{k === 0 ? `${t(`axis.${data.xKey}`)} ${data.x[i]}` : data.x[i]}</text>
            ))}
      </svg>
      <ul class="legend">
        {data.series.map((s, k) => (
          <li key={s.key}><i style={{ background: COLOURS[k] }} />{t(`ser.${s.key}`)}</li>
        ))}
      </ul>
    </section>
  );
}

/** Marks the sides where more of a table is hidden; the stylesheet draws a shadow there. */
function useEdges() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const mark = () => {
      el.toggleAttribute('data-before', el.scrollLeft > 1);
      el.toggleAttribute('data-after', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    // In the next frame: Safari reports an error when the marking itself changes the layout being measured
    const size = new ResizeObserver(() => requestAnimationFrame(mark));
    size.observe(el);
    size.observe(el.firstElementChild!);
    el.addEventListener('scroll', mark, { passive: true });
    return () => size.disconnect();
  }, []);
  return ref;
}

const FIRST = 12;
function Table({ data, prefs, t }: { data: TableData; prefs: Prefs; t: T }) {
  const [all, setAll] = useState(false);
  const edges = useEdges();
  const wide = data.cols.map((c) => (c.wide ? 'wide-only' : undefined));
  const cell = (v: TableData['rows'][number][number], kind: TableData['cols'][number]['kind']) =>
    kind === 'raw' ? String(v) : formatVal({ kind, v: typeof v === 'number' ? D(v) : v } as Val, prefs, t);
  return (
    <section class="card">
      <h2>{t('table')}</h2>
      <div class="table-wrap" ref={edges} tabIndex={0} role="region" aria-label={t('table')}>
        <table>
          <thead><tr>{data.cols.map((c, k) => <th key={c.key} scope="col" class={wide[k]}>{t(`col.${c.key}`)}</th>)}</tr></thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i} hidden={!all && i >= FIRST}>{r.map((v, k) => <td key={k} class={wide[k]}>{cell(v, data.cols[k]!.kind)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length > FIRST && <button type="button" class="btn no-print" onClick={() => setAll(!all)}>{t(all ? 'showLess' : 'showAll')} ({data.rows.length})</button>}
    </section>
  );
}

export function Compare({ def, raw, prefs, t }: ExtraProps) {
  const [saved, setOther] = useState<{ raw: Raw; prefs: Prefs } | null>(null);
  // Follows the mode of the first scenario, and later changes of units or number format
  const other = saved && {
    ...reformat(def, switchUnits(def, saved.raw, saved.prefs, prefs.units), saved.prefs.format, prefs.format),
    ...(raw.mode ? { mode: raw.mode } : {}),
  };
  const a = useMemo(() => run(def, raw, prefs), [raw, prefs]);
  const b = useMemo(() => (other ? run(def, other, prefs) : null), [saved, raw.mode, prefs]);
  if (!other)
    return <button type="button" class="btn no-print" data-act="compare" onClick={() => setOther({ raw, prefs })}>{t('compare')}</button>;
  const outs = (r: typeof a | null): Out[] => (r?.ok ? [r.result.main, ...(r.result.more ?? [])] : []);
  const second = outs(b);
  return (
    <section class="card compare">
      <h2>{t('compare')}</h2>
      <div class="compare-forms">
        <div>
          <h3>{t('scenario', { n: '2' })}</h3>
          <Fields def={def} raw={other} errors={b && !b.ok ? b.errors : {}} prefs={prefs} t={t} prefix="b" onInput={(c) => setOther({ raw: { ...other, ...c }, prefs })} onEnter={() => {}} onUnit={(id, to) => setOther({ raw: changeUnit(def, other, prefs, id, to), prefs })} />
        </div>
      </div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label={t('compare')}>
        <table>
          <thead><tr><th scope="col">{t('result')}</th><th scope="col">{t('scenario', { n: '1' })}</th><th scope="col">{t('scenario', { n: '2' })}</th><th scope="col">{t('difference')}</th></tr></thead>
          <tbody>
            {outs(a).map((o) => {
              const x = second.find((s) => s.key === o.key);
              const numeric = x && Decimal.isDecimal(o.v) && Decimal.isDecimal(x.v);
              return (
                <tr key={o.key}>
                  <td>{t(`out.${o.key}`)}</td>
                  <td>{formatVal(o, prefs, t)}</td>
                  <td>{x ? formatVal(x, prefs, t) : '—'}</td>
                  <td>{numeric ? formatVal({ ...o, v: (x.v as Decimal).minus(o.v as Decimal), signed: true } as Val, prefs, t) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" class="btn no-print" onClick={() => setOther(null)}>{t('compareClose')}</button>
    </section>
  );
}
