import { store } from '../store.ts';

/** Home page: category filter and moving cards by mouse, touch and keyboard. The saved order is applied by an inline script. */
export const HOME_AD_AFTER = 6;
/** The ad stays after the first rows, whatever the order of the cards. */
function settleAd(list: HTMLElement) {
  const ad = list.querySelector('.ad-cell');
  if (ad) list.insertBefore(ad, [...list.children].filter((c) => c !== ad)[HOME_AD_AFTER] ?? null);
}

export function startHome(list: HTMLElement) {
  const cards = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-id]')];
  const filters = document.querySelectorAll<HTMLButtonElement>('[data-filter]');
  for (const b of filters)
    b.addEventListener('click', () => {
      for (const o of filters) o.setAttribute('aria-pressed', String(o === b));
      for (const c of cards()) c.hidden = b.dataset.filter !== 'all' && c.dataset.cat !== b.dataset.filter;
    });

  const toggle = document.querySelector<HTMLButtonElement>('[data-arrange]');
  if (!toggle) return;
  const save = () => {
    settleAd(list);
    store.setOrder(cards().map((c) => c.dataset.id!));
  };
  const move = (card: HTMLElement, by: -1 | 1) => {
    const other = cards()[cards().indexOf(card) + by];
    if (!other) return;
    if (by < 0) other.before(card);
    else other.after(card);
    save();
  };
  toggle.addEventListener('click', () => {
    const on = !('arranging' in list.dataset);
    toggle.querySelector('span')!.textContent = on ? toggle.dataset.done! : toggle.dataset.label!;
    toggle.setAttribute('aria-pressed', String(on));
    if (on) list.dataset.arranging = '';
    else delete list.dataset.arranging;
    for (const c of cards()) {
      c.querySelector('.card-move')?.remove();
      if (!on) continue;
      const box = Object.assign(document.createElement('div'), { className: 'card-move' });
      for (const [by, sign, text] of [[-1, '←', list.dataset.up!], [1, '→', list.dataset.down!]] as const) {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', textContent: sign });
        b.setAttribute('aria-label', text.replace('{name}', c.querySelector('.card-name')!.textContent!));
        b.addEventListener('click', () => {
          move(c, by);
          b.focus();
        });
        box.append(b);
      }
      c.append(box);
    }
  });

  let dragged: HTMLElement | null = null;
  list.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement;
    if (!('arranging' in list.dataset) || target.closest('button')) return;
    dragged = target.closest<HTMLElement>('[data-id]');
    if (!dragged) return;
    e.preventDefault();
    dragged.dataset.dragging = '';
    list.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove', (e) => {
    if (!dragged) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-id]');
    if (!over || over === dragged || over.parentElement !== list) return;
    const all = cards();
    if (all.indexOf(over) < all.indexOf(dragged)) over.before(dragged);
    else over.after(dragged);
  });
  const drop = () => {
    if (!dragged) return;
    delete dragged.dataset.dragging;
    dragged = null;
    save();
  };
  list.addEventListener('pointerup', drop);
  list.addEventListener('pointercancel', drop);
}

/** Runs inline right after the list, before it is painted: starred cards first, then the visitor's order. */
export const HOME_ORDER_SCRIPT = `(function(){try{var l=document.getElementById('cards'),g=function(k){var v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]},
f=g('wp.fav'),o=g('wp.order'),d=l.querySelector('.ad-cell'),a=[].filter.call(l.children,function(c){return c!==d}),r=function(c){var i=o.indexOf(c.dataset.id);return(f.indexOf(c.dataset.id)<0?1e4:0)+(i<0?1e3:i)};
a.map(function(c,i){if(f.indexOf(c.dataset.id)>=0)c.dataset.fav='';return[r(c),i,c]}).sort(function(x,y){return x[0]-y[0]||x[1]-y[1]}).forEach(function(x,i){if(i===6&&d)l.appendChild(d);l.appendChild(x[2])})}catch(_){}})()`.replace(/\n/g, '');

/**
 * Runs inline above the calculator: the last three calculators of the history, one tap each. Basic stands right below and is left out. The history is the only
 * source, so clearing it or switching it off removes the row, and health calculators, which are never saved, never appear.
 */
export const HOME_RECENT_SCRIPT = `(function(){var n=document.getElementById('recent'),m=JSON.parse(n.dataset.names);
function r(){var h=[],s={},u=[];try{s=JSON.parse(localStorage.getItem('wp.settings'))||{};h=JSON.parse(localStorage.getItem('wp.history'))||[]}catch(_){}
if(s.remember!=='off'&&Array.isArray(h))h.forEach(function(e){var c=e&&e.calc;if(u.length<3&&c!=='basic'&&Object.prototype.hasOwnProperty.call(m,c)&&u.indexOf(c)<0)u.push(c)});
n.textContent='';u.forEach(function(c){var a=document.createElement('a');a.href=m[c][1];a.textContent=m[c][0];a.className='btn';n.appendChild(a)});n.hidden=!u.length}
r();addEventListener('wp:store',r);addEventListener('wp:settings',r)})()`.replace(/\n/g, '');
