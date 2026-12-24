export type Labels = Record<string, string>;
/** Calculator labels first, then shared strings. A missing key is visible on purpose: tests fail on "⟦". */
export const translator = (labels: Labels, ui: Labels) => (key: string, vars?: Record<string, string>) => {
  const s = labels[key] ?? ui[key] ?? `⟦${key}⟧`;
  return vars ? s.replace(/\{([\w.]+)\}/g, (all, n: string) => vars[n] ?? all) : s;
};
export type T = ReturnType<typeof translator>;
