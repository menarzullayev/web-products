import { useEffect, useRef, useState } from 'preact/hooks';
import { THEME_IDS } from '@wp/themes';
import accents from '@wp/themes/generated/accents.json';
import { formatVal, type Prefs } from '@wp/calc';
import { download } from '../calculator/actions.ts';
import { translator, type Labels, type T } from '../calculator/text.ts';
import { DEFAULTS, getSettings, prefsFor, resetSettings, setSettings, SETTINGS, storage, type Lang, type SettingName } from '../settings.ts';
import { MAX, store, type HistoryEntry } from '../store.ts';
import { exportData, importData, MAX_BYTES, parseBackup } from '../transfer.ts';

import { search, type IndexItem } from '../search.ts';
export type View = 'theme' | 'settings' | 'history' | 'search' | 'language';
export interface PanelProps {
  view: View;
  lang: Lang;
  strings: Labels;
  index: IndexItem[];
  languages: { lang: string; name: string; url: string }[];
  /** Changes on every opening, so the panel starts fresh. */
  onClose: () => void;
}

const TITLES: Record<View, string> = { theme: 'set.theme', settings: 'look', history: 'history', search: 'searchLabel', language: 'languages' };

export function Panel(props: PanelProps) {
  const t = translator(props.strings, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState(props.view);
  const [, redraw] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
    const update = () => redraw((n) => n + 1);
    window.addEventListener('wp:settings', update);
    window.addEventListener('wp:store', update);
    return () => {
      window.removeEventListener('wp:settings', update);
      window.removeEventListener('wp:store', update);
    };
  }, []);
  const title = view === 'settings' ? t('settingsTitle') : t(TITLES[view]);
  return (
    <dialog ref={dialog} class="panel" aria-labelledby="panel-title" data-view={view} onClose={props.onClose} onClick={(e) => e.target === dialog.current && dialog.current!.close()}>
      <div class="panel-head">
        <h2 id="panel-title">{title}</h2>
        <button type="button" class="icon-btn" aria-label={t('close')} onClick={() => dialog.current!.close()}><span aria-hidden="true">✕</span></button>
      </div>
      <div class="panel-body">
        {!storage.works() && view !== 'search' && view !== 'language' && <p class="field-error" role="alert">{t('notKept')}</p>}
        {view === 'theme' && (
          <>
            <Look t={t} short />
            <button type="button" class="btn" onClick={() => setView('settings')}>{t('moreSettings')}</button>
          </>
        )}
        {view === 'settings' && <SettingsView t={t} {...props} />}
        {view === 'history' && <History t={t} {...props} />}
        {view === 'search' && <Search t={t} index={props.index} lang={props.lang} />}
        {view === 'language' && (
          <ul class="list">
            {props.languages.map((l) => <li key={l.lang}><a class="link-row" href={l.url} lang={l.lang} hreflang={l.lang} aria-current={l.lang === props.lang ? 'page' : undefined}>{l.name}</a></li>)}
          </ul>
        )}
      </div>
    </dialog>
  );
}

function Choice({ name, t, hint, show }: { name: SettingName; t: T; hint?: string; show?: (v: string) => string }) {
  const value = getSettings()[name];
  return (
    <fieldset class="setting" data-setting={name}>
      <legend>{t(`set.${name}`)}</legend>
      <div class="segmented">
        {SETTINGS[name].map((v) => (
          <button key={v} type="button" class="seg" aria-pressed={v === value} data-value={v} onClick={() => setSettings({ [name]: v })}>{show ? show(v) : t(`val.${v}`)}</button>
        ))}
      </div>
      {hint && <p class="setting-hint">{hint}</p>}
    </fieldset>
  );
}

function Look({ t, short }: { t: T; short?: boolean }) {
  const s = getSettings();
  const active = s.theme === 'auto' ? window.__wp!.theme : s.theme;
  const colours = (accents as Record<string, string[]>)[active]!;
  return (
    <div>
      <Choice name="mode" t={t} />
      <fieldset class="setting" data-setting="theme">
        <legend>{t('set.theme')}</legend>
        <div class="theme-list">
          {THEME_IDS.map((id) => (
            <button key={id} type="button" class="theme-choice" aria-pressed={id === active} data-value={id} onClick={() => setSettings({ theme: id, accent: '0' })}>
              <i style={{ background: (accents as Record<string, string[]>)[id]![0] }} />
              {t(`theme.${id}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset class="setting" data-setting="accent">
        <legend>{t('set.accent')}</legend>
        <div class="swatches">
          {colours.map((c, i) => (
            <button key={c} type="button" class="swatch" style={{ background: c }} aria-label={t('accentN', { n: String(i + 1) })} aria-pressed={s.accent === String(i)} data-value={i} onClick={() => setSettings({ accent: String(i) })} />
          ))}
        </div>
      </fieldset>
      {!short && (
        <>
          <Choice name="text" t={t} />
          <Choice name="density" t={t} />
        </>
      )}
    </div>
  );
}

function SettingsView({ t, index }: PanelProps & { t: T }) {
  const [message, setMessage] = useState('');
  const installed = matchMedia('(display-mode: standalone)').matches;
  const save = (ok: boolean) => !ok && setMessage(t('notKept'));
  return (
    <>
      <section><h3>{t('look')}</h3><Look t={t} /></section>
      <section>
        <h3>{t('numbers')}</h3>
        <Choice name="units" t={t} />
        <Choice name="format" t={t} show={(v) => ({ point: '1,234.5', space: '1 234,5', comma: '1.234,5' })[v] ?? t('val.auto')} />
        <Choice name="decimals" t={t} show={(v) => (v === 'auto' ? t('val.auto') : v)} />
        <Choice name="currency" t={t} show={(v) => (v === 'auto' ? t('val.auto') : v)} hint={t('currencyNote')} />
      </section>
      <section>
        <h3>{t('comfort')}</h3>
        <Choice name="shortcuts" t={t} hint={t('shortcutsHint')} />
        <Choice name="motion" t={t} />
        <Choice name="contrast" t={t} />
        <Choice name="sound" t={t} />
        {'vibrate' in navigator && <Choice name="vibration" t={t} />}
      </section>
      <section>
        <h3>{t('personal')}</h3>
        <Choice name="remember" t={t} hint={t('healthPrivate')} />
        {installed && (
          <div class="setting">
            <label for="start-page">{t('start')}</label>
            <select id="start-page" onChange={(e) => save(store.setStart(e.currentTarget.value))}>
              <option value="">{t('startHome')}</option>
              {index.map((i) => <option key={i.id} value={i.id} selected={store.start() === i.id}>{i.name}</option>)}
            </select>
          </div>
        )}
      </section>
      <section>
        <h3>{t('data')}</h3>
        <div class="list">
          <button type="button" class="btn" data-act="export" onClick={() => download('sunnycalculator-settings.json', new Blob([exportData()], { type: 'application/json' }))}>{t('export')}</button>
          <div class="setting">
            <label for="import-file">{t('import')}</label>
            <input
              id="import-file"
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const input = e.currentTarget;
                const file = input.files?.[0];
                if (!file) return;
                const backup = file.size <= MAX_BYTES ? parseBackup(await file.text()) : null;
                input.value = '';
                if (!backup) return setMessage(t('importBad'));
                if (confirm(t('importAsk'))) setMessage(importData(backup) ? t('importDone') : t('notKept'));
              }}
            />
          </div>
          <button type="button" class="btn" data-act="reset-all" onClick={() => confirm(t('resetAsk')) && resetSettings()}>{t('resetAll')}</button>
        </div>
        <p role="status" class="setting-hint">{message}</p>
      </section>
    </>
  );
}

function Search({ t, index, lang }: { t: T; index: IndexItem[]; lang: string }) {
  const [q, setQ] = useState('');
  const found = search(index, q, lang);
  return (
    <>
      <input
        type="search"
        aria-label={t('searchLabel')}
        placeholder={t('searchLabel')}
        autofocus
        value={q}
        onInput={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && found[0] && location.assign(found[0].url)}
      />
      <ul class="list" aria-live="polite">
        {found.map((i) => <li key={i.id}><a class="link-row" href={i.url}>{i.name}</a><span class="setting-hint">{i.tag}</span></li>)}
      </ul>
      {!found.length && <p>{t('nothingFound')}</p>}
    </>
  );
}

function History({ t, index, lang }: PanelProps & { t: T }) {
  const [folder, setFolder] = useState('');
  const [adding, setAdding] = useState(false);
  const list = store.history();
  const folders = store.folders();
  const prefs: Prefs = prefsFor(lang, { ...DEFAULTS, ...getSettings() });
  const shown = folder ? list.filter((e) => e.folder === folder) : list;
  const update = (id: string, change: Partial<HistoryEntry>) => store.setHistory(store.history().map((e) => (e.id === id ? { ...e, ...change } : e)));
  const url = (e: HistoryEntry) => {
    const item = index.find((i) => i.id === e.calc);
    return item && `${item.url}#${new URLSearchParams(e.values)}`;
  };
  return (
    <>
      <div class="setting">
        <label for="folder-filter">{t('folder')}</label>
        <select id="folder-filter" value={folder} onChange={(e) => setFolder(e.currentTarget.value)}>
          <option value="">{t('allEntries')}</option>
          {folders.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        {adding ? (
          <form
            class="setting"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get('folder')).trim();
              if (name) store.setFolders([...new Set([...folders, name])]);
              setAdding(false);
            }}
          >
            <label for="folder-new">{t('folderName')}</label>
            <input id="folder-new" name="folder" maxLength={MAX.folder} required />
            <button class="btn btn-primary">{t('add')}</button>
          </form>
        ) : (
          <button type="button" class="btn" data-act="new-folder" disabled={folders.length >= MAX.folders} onClick={() => setAdding(true)}>{t('newFolder')}</button>
        )}
        {folder && (
          <button
            type="button"
            class="btn"
            onClick={() => {
              if (!confirm(t('deleteFolderAsk'))) return;
              store.setFolders(folders.filter((f) => f !== folder));
              store.setHistory(list.map(({ folder: f, ...e }) => (f === folder || !f ? e : { ...e, folder: f })));
              setFolder('');
            }}
          >
            {t('deleteFolder')}
          </button>
        )}
      </div>
      {!shown.length && <p>{t('historyEmpty')}</p>}
      <ul class="list history">
        {shown.map((e) => {
          const at = new Date(e.at);
          const href = url(e);
          return (
            <li key={e.id} data-entry={e.id}>
              <p><strong>{e.name ?? index.find((i) => i.id === e.calc)?.name ?? e.calc}</strong>: {e.shown}</p>
              {e.note && <p class="setting-hint">{e.note}</p>}
              <p class="setting-hint">{formatVal({ kind: 'date', v: { y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate() } }, prefs, t)}{e.folder && ` · ${e.folder}`}</p>
              {href && <a class="link-row" href={href} onClick={() => location.pathname === new URL(href, location.href).pathname && setTimeout(() => location.reload())}>{t('open')}</a>}
              <details>
                <summary>{t('edit')}</summary>
                <form
                  class="setting"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const data = new FormData(ev.currentTarget);
                    const get = (k: string) => String(data.get(k) ?? '').trim() || undefined;
                    update(e.id, { name: get('name'), note: get('note'), folder: get('folder') });
                  }}
                >
                  <label>{t('name')}<input name="name" maxLength={MAX.name} defaultValue={e.name ?? ''} /></label>
                  <label>{t('note')}<textarea name="note" maxLength={MAX.note} rows={2} defaultValue={e.note ?? ''} /></label>
                  <label>
                    {t('folder')}
                    <select name="folder">
                      <option value="">{t('noFolder')}</option>
                      {folders.map((f) => <option key={f} value={f} selected={f === e.folder}>{f}</option>)}
                    </select>
                  </label>
                  <button class="btn btn-primary">{t('save')}</button>
                </form>
              </details>
              <button type="button" class="btn btn-quiet" data-act="delete" onClick={() => store.setHistory(store.history().filter((x) => x.id !== e.id))}>{t('delete')}</button>
            </li>
          );
        })}
      </ul>
      {!!list.length && (
        <button type="button" class="btn" data-act="clear-history" onClick={() => confirm(t('clearAsk')) && (store.setHistory([]), store.clearLast())}>{t('clearAll')}</button>
      )}
    </>
  );
}
