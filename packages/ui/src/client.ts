import { h, hydrate } from 'preact';
import type { CalcDef } from '@wp/calc';
import { Calculator, type CalculatorProps } from './calculator/Calculator.tsx';
import { applySettings } from './settings.ts';

/** Starts one page: first the calculator, then everything else. `defs` loads only the calculator this page needs. */
export async function start(defs: Record<string, () => Promise<{ default: CalcDef }>>) {
  applySettings();
  for (const q of ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)'])
    matchMedia(q).addEventListener('change', applySettings);
  const root = document.getElementById('calculator');
  const data = document.getElementById('calculator-data');
  if (root && data) {
    const props = JSON.parse(data.textContent!) as Omit<CalculatorProps, 'def'> & { id: string };
    const { default: def } = await defs[props.id]!();
    if (def.view === 'graph') hydrate(h((await import('./calculator/Graph.tsx')).Graph, { ...props, def }), root);
    else if (def.view === 'notebook') {
      hydrate(h((await import('./calculator/Notebook.tsx')).Notebook, { ...props, def }), root);
    } else await plain(root, props, def);
  }
  // After the first paint: until then every byte belongs to the page itself
  requestAnimationFrame(() => setTimeout(() => import('./motion.ts').then((m) => m.startMotion()).catch(() => {})));
  if (!document.body.classList.contains('embed-body')) import('./chrome.ts').then((m) => m.chrome()).catch(() => {});
}
async function plain(root: HTMLElement, props: Omit<CalculatorProps, 'def'>, def: CalcDef) {
  const Keypad = def.fields.some((f) => f.kind === 'expr') ? (await import('./calculator/Keypad.tsx')).Keypad : undefined;
  const Rows = def.fields.some((f) => f.kind === 'rows') ? (await import('./calculator/Rows.tsx')).Rows : undefined;
  const Slider = !props.embed && def.fields.some((f) => 'slider' in f) ? (await import('./calculator/Slider.tsx')).Slider : undefined;
  const Sentences = def.sentences && !props.embed ? (await import('./calculator/Sentences.tsx')).Sentences : undefined;
  hydrate(h(Calculator, { ...props, def, Keypad, Rows, Slider, Sentences }), root);
  // Ready before a click needs it: browsers allow the clipboard only right after a gesture
  root.addEventListener('pointerdown', () => void import('./calculator/actions.ts').catch(() => {}), { once: true });
}
