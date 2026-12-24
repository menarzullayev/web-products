/**
 * Vite plugin: leaves out decimal.js methods that no calculator needs (about 2.5 KB gzipped).
 * Vitest uses it too, so a formula that needs a removed method fails its unit test, not the visitor.
 * Trigonometry lives in src/core/trig.ts and is loaded only by the calculators that use it.
 */
const UNUSED = [
  'cosine', 'hyperbolicCosine', 'hyperbolicSine', 'hyperbolicTangent', 'inverseCosine', 'inverseHyperbolicCosine', 'inverseHyperbolicSine',
  'inverseHyperbolicTangent', 'inverseSine', 'inverseTangent', 'sine', 'tangent', 'toBinary', 'toHexadecimal', 'toOctal', 'toFraction', 'toNearest', 'cubeRoot',
  'logarithm', 'clampedTo', 'toPrecision', 'dividedToIntegerBy', 'truncated', 'isPositive',
];
/** Static twins (Decimal.sin and so on). Kept: clone, isDecimal, set, config, max, min, sum. */
const UNUSED_STATIC =
  'abs acos acosh add asin asinh atan atanh atan2 cbrt ceil clamp cos cosh div exp floor hypot ln log log10 log2 mod mul pow random round sign sin sinh sqrt sub tan tanh trunc'.split(' ');
export function slimDecimal() {
  return {
    name: 'slim-decimal',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (!/decimal\.js[\\/]decimal\.mjs/.test(id)) return undefined;
      let out = code.replace(/\r\n/g, '\n');
      for (const name of UNUSED) {
        const next = out.replace(new RegExp(`^P\\.${name} = [^]*?^};\\n`, 'm'), '');
        if (next === out) throw new Error(`slim-decimal: "${name}" not found; decimal.js has changed`);
        out = next;
      }
      for (const name of UNUSED_STATIC) out = out.replace(new RegExp(`^ +Decimal\\.${name} = ${name};.*\\n`, 'm'), '');
      // The settings are written once, in decimal.ts, so they need no checks here
      const slim = out.replace(/^function config\(obj\) \{[^]*?^}\n/m, 'function config(obj) {\n  return Object.assign(this, obj);\n}\n');
      if (slim === out) throw new Error('slim-decimal: config() has changed');
      out = slim;
      // Only for printing in Node
      out = out.replace(/^P\[Symbol\.for\('nodejs.*\n/m, '');
      // 1025 digits of each constant do not compress. ln 10 is needed to 40 digits plus guard digits; pi only by the removed methods
      for (const [name, digits] of [['LN10', 150], ['PI', 10]] as const) {
        const next = out.replace(new RegExp(`^( +${name} = '[\\d.]{${digits}})\\d+'`, 'm'), "$1'");
        if (next === out) throw new Error(`slim-decimal: ${name} not found; decimal.js has changed`);
        out = next;
      }
      // Hexadecimal, octal and binary text is rejected by parseNumber long before it could get here
      const other = 'return isDecimal.test(v) ? parseDecimal(x, v) : parseOther(x, v);';
      if (!out.includes(other)) throw new Error('slim-decimal: the constructor of decimal.js has changed');
      return { code: out.replace(other, "if (isDecimal.test(v)) return parseDecimal(x, v);\n      throw Error(invalidArgument + v);"), map: null };
    },
  };
}
