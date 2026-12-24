/** WCAG 2 colour maths on #rrggbb strings. */
type RGB = [number, number, number];
const parse = (hex: string): RGB => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
};
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const luminance = (hex: string) => {
  const [r, g, b] = parse(hex).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
/** `share` of `b` mixed into `a` (0..1). Also the result of painting b with that opacity over a. */
export const mix = (a: string, b: string, share: number) => {
  const [x, y] = [parse(a), parse(b)];
  return toHex(x.map((v, i) => v + (y[i]! - v) * share));
};
/** The better of two text colours on a background. */
export const onColor = (bg: string, dark = '#111111', light = '#ffffff') => (contrast(bg, dark) >= contrast(bg, light) ? dark : light);
/** Moves `color` towards black or white, in small steps, until it is readable on every background. */
export function readable(color: string, backgrounds: string[], min = 4.5): string {
  const ok = (c: string) => backgrounds.every((b) => contrast(c, b) >= min);
  for (let share = 0; share <= 1.0001; share += 0.04)
    for (const end of ['#000000', '#ffffff']) if (ok(mix(color, end, share))) return mix(color, end, share);
  throw new Error(`No readable shade of ${color} on ${backgrounds.join(', ')}`);
}
