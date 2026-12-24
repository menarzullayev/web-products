/**
 * Until a web font arrives the page is drawn with a font of the device. Stretched to the same width, it breaks
 * lines at the same places, so the page does not move when the web font takes over.
 * Widths in percent of Arial (or Times New Roman), measured on sentences of the site: regular, bold.
 */
const LATIN = 'U+0000-024F,U+02B0-02FF,U+1E00-1EFF,U+2000-2BFF';
const CYRILLIC = 'U+0400-052F,U+2116';
interface Width { regular: number; bold: number; ascent: number; descent: number; range?: string; serif?: boolean; /** The usual Android font (Roboto, Noto Serif) against the base; Noto Serif is an estimate. */ roboto: [number, number] }
const R: [number, number] = [0.997, 0.941];
const WIDTHS: Record<string, Width> = {
  'Plus Jakarta Sans Variable': { regular: 105, bold: 100.9, ascent: 104, descent: 22, range: LATIN, roboto: R },
  'Inter Variable': { regular: 106.5, bold: 102.3, ascent: 97, descent: 24, roboto: R },
  'DM Sans Variable': { regular: 104, bold: 102.2, ascent: 99, descent: 31, range: LATIN, roboto: R },
  'Space Grotesk Variable': { regular: 109.2, bold: 101.9, ascent: 98, descent: 29, range: LATIN, roboto: R },
  'Manrope Variable': { regular: 101.8, bold: 98.9, ascent: 107, descent: 30, range: CYRILLIC, roboto: [1.018, 0.959] },
  'IBM Plex Sans': { regular: 101.1, bold: 98.5, ascent: 103, descent: 28, roboto: R },
  'Archivo Black': { regular: 115, bold: 115, ascent: 104, descent: 31, range: LATIN, roboto: R },
  'Newsreader Variable': { regular: 105.2, bold: 106.9, ascent: 74, descent: 27, range: LATIN, serif: true, roboto: [1.17, 1.17] },
  'Lora Variable': { regular: 114, bold: 112.9, ascent: 101, descent: 27, range: CYRILLIC, serif: true, roboto: [1.17, 1.17] },
};
const local = (...names: string[]) => names.map((n) => `local('${n}')`).join(',');

/** Adds the stand-ins to the CSS of a theme and names them behind each web font. */
export function withFallbacks(css: string): string {
  const faces: string[] = [];
  let out = css;
  for (const [name, w] of Object.entries(WIDTHS)) {
    if (!out.includes(`'${name}'`)) continue;
    const face = (family: string, src: string, weight: string, width: number) => {
      const p = (v: number) => `${v.toFixed(1)}%`;
      faces.push(`@font-face{font-family:'${family}';src:${src};font-weight:${weight};size-adjust:${p(width)};ascent-override:${p((w.ascent / width) * 100)};descent-override:${p((w.descent / width) * 100)};line-gap-override:0%${w.range ? `;unicode-range:${w.range}` : ''}}`);
    };
    const [a, b] = [`${name} A`, `${name} B`];
    // Archivo Black is black at every weight
    const black = name === 'Archivo Black';
    const [plain, bold] = w.serif ? [local('Times New Roman', 'TimesNewRomanPSMT', 'Liberation Serif'), local('Times New Roman Bold', 'TimesNewRomanPS-BoldMT', 'Liberation Serif Bold')] : [local('Arial', 'ArialMT', 'Liberation Sans'), local('Arial Bold', 'Arial-BoldMT', 'Liberation Sans Bold')];
    face(a, black ? bold : plain, '100 550', w.regular);
    face(a, bold, '551 900', w.bold);
    const [r, rb] = w.serif ? [local('Noto Serif', 'NotoSerif'), local('Noto Serif Bold', 'NotoSerif-Bold')] : [local('Roboto', 'Roboto-Regular'), local('Roboto Bold', 'Roboto-Bold')];
    face(b, black ? rb : r, '100 550', w.regular / w.roboto[0]);
    face(b, rb, '551 900', w.bold / w.roboto[1]);
    out = out.replaceAll(`'${name}'`, `'${name}', '${a}', '${b}'`);
  }
  return `${faces.join('\n')}\n${out}`;
}
