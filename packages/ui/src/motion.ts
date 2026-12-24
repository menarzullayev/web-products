import sheet from './motion.css?url';

/**
 * Movement on top of a page that already works. The page itself always holds the final value at once: everything here
 * is a short-lived copy or a class, so copying, screen readers and tests never see a half-way state.
 */
const moves = () => document.documentElement.dataset.motion !== 'reduced' && !document.hidden;

const ROLL = 260;
const DIGITS = [...'0123456789'].join('\n');
/** The copy that is rolling over each result, with its digit strips counted from the right. */
const rolling = new Map<HTMLElement, { strips: (HTMLElement | null)[]; end: () => void }>();

const changed = new WeakMap<HTMLElement, number>();

/** Each digit turns from the old figure to the new one, like a counter. A newer value takes over from where the strips are. */
function roll(node: Text, old: string) {
  const el = node.parentElement!;
  const text = node.data;
  const before = rolling.get(el);
  // Where every strip is right now, before the running copy goes
  const at = (n: number) => {
    const strip = before?.strips[n];
    if (strip) return -new DOMMatrix(getComputedStyle(strip).transform).f / (strip.offsetHeight / 10);
    const c = old.at(-1 - n);
    return c && /\d/.test(c) ? +c : 0;
  };
  const from = [...text].map((_, n) => at(n));
  before?.end();
  // Under a dragged slider the figure itself runs: a copy started anew on every frame would never get anywhere
  const hurry = performance.now() - (changed.get(el) ?? -1000) < 100;
  changed.set(el, performance.now());
  if (hurry || old === text || text.length > 24 || !moves()) return;
  const style = getComputedStyle(el);
  const layer = document.createElement('div');
  layer.className = 'roll';
  layer.ariaHidden = 'true';
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontVariantNumeric', 'fontFeatureSettings', 'color'] as const) layer.style[p] = style[p];
  const strips: (HTMLElement | null)[] = [];
  const range = document.createRange();
  for (let i = 0; i < text.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const box = range.getBoundingClientRect();
    const cell = document.createElement('span');
    Object.assign(cell.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px`, lineHeight: `${box.height}px` });
    const digit = /\d/.test(text[i]!);
    if (digit) {
      const strip = document.createElement('i');
      strip.textContent = DIGITS;
      strip.dataset.to = text[i];
      cell.append(strip);
    } else cell.textContent = text[i]!;
    strips.unshift(digit ? (cell.firstChild as HTMLElement) : null);
    layer.append(cell);
  }
  document.body.append(layer);
  const easing = style.getPropertyValue('--roll').trim() || 'ease-out';
  strips.forEach((strip, n) => strip?.animate([`${-10 * from[n]!}%`, `${-10 * +strip.dataset.to!}%`].map((y) => ({ transform: `translateY(${y})` })), { duration: ROLL, easing, fill: 'both' }));
  el.dataset.rolling = '';
  const timer = setTimeout(() => end(), ROLL);
  const end = () => {
    clearTimeout(timer);
    layer.remove();
    delete el.dataset.rolling;
    rolling.delete(el);
  };
  rolling.set(el, { strips, end });
}

/** The sun of the logo dips and rises once after a result, when the visitor pauses. */
let pause: ReturnType<typeof setTimeout>;
function sun() {
  clearTimeout(pause);
  pause = setTimeout(() => {
    if (!moves()) return;
    const { dataset } = document.documentElement;
    dataset.dip = '';
    setTimeout(() => delete dataset.dip, 620);
  }, 400);
}

/** The light behind the page follows the visitor's clock while the page stays open. */
export const partOfDay = (hour: number) => (hour < 5 || hour > 20 ? 'night' : hour < 10 ? 'morning' : hour < 17 ? 'day' : 'evening');
function light() {
  const now = new Date();
  document.documentElement.dataset.sun = partOfDay(now.getHours());
  setTimeout(light, 3_600_000 - (now.getTime() % 3_600_000) + 1000);
}

/** Its own stylesheet, so that none of it holds up the first paint; nothing moves before it is there. */
const styles = () =>
  new Promise((done, fail) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: sheet });
    link.onload = done;
    link.onerror = fail;
    document.head.append(link);
  });

export async function startMotion() {
  await styles();
  const root = document.getElementById('calculator');
  if (root)
    new MutationObserver((list) => {
      const first = new Map<Node, string>();
      for (const m of list) if (m.type === 'characterData' && !first.has(m.target)) first.set(m.target, m.oldValue!);
      for (const [node, old] of first) {
        const el = node.parentElement;
        if (!el?.matches('.result-value, .result-more dd') || el.childNodes.length > 1) continue;
        roll(node as Text, old);
        if (el.matches('.result-value')) sun();
      }
    }).observe(root, { subtree: true, characterData: true, characterDataOldValue: true });
  if (document.body.classList.contains('embed-body')) return;
  light();
  // A key typed on a real keyboard goes down on the screen too
  document.addEventListener('keydown', (e) => {
    const key = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: 'back', ',': '.', '(': '()', ')': '()' }[e.key] ?? e.key;
    const button = [...document.querySelectorAll<HTMLElement>('.keypad .key')].find((b) => b.dataset.key === key);
    if (!button || !(e.target as Element).closest?.('.field-input, body:not(:has(dialog[open]))')) return;
    button.dataset.down = '';
    setTimeout(() => delete button.dataset.down, 110);
  });
  // The small drawings are always there; each is drawn once more when it comes into view
  const seen = new IntersectionObserver((list) => {
    for (const { isIntersecting, target } of list)
      if (isIntersecting) {
        (target as HTMLElement).dataset.play = '';
        seen.unobserve(target);
      }
  }, { threshold: 0.6 });
  document.querySelectorAll('.card-live').forEach((e) => seen.observe(e));
}
