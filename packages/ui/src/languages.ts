import type { NumberFormat, UnitSystem } from '@wp/calc';

interface LanguageConfig {
  /** Name in the language itself. */
  name: string;
  /** What the language means until the visitor chooses. */
  units: UnitSystem;
  format: NumberFormat;
  currency: Currency;
}
/**
 * Example amounts are written in dollars and multiplied by this, so that a price, a wage or a loan is
 * believable in each currency. It is not an exchange rate and never touches what a visitor typed.
 */
export const CURRENCIES = { $: 1, '€': 1, '₽': 50, R$: 2, soʻm: 5000 } as const;
export type Currency = keyof typeof CURRENCIES;

/**
 * The one place that lists languages. To add one: an entry here, plus `<lang>.json` files in
 * packages/ui/src/i18n (three), src/content, src/content/<calculator> and src/glossary.
 */
export const LANGUAGES = {
  en: { name: 'English', units: 'imperial', format: 'point', currency: '$' },
  es: { name: 'Español', units: 'metric', format: 'comma', currency: '€' },
  ru: { name: 'Русский', units: 'metric', format: 'space', currency: '₽' },
  pt: { name: 'Português', units: 'metric', format: 'comma', currency: 'R$' },
  uz: { name: 'Oʻzbekcha', units: 'metric', format: 'space', currency: 'soʻm' },
} as const satisfies Record<string, LanguageConfig>;
export type Lang = keyof typeof LANGUAGES;
export const LANGS = Object.keys(LANGUAGES) as Lang[];
export const scaleOf = (currency: string) => CURRENCIES[currency as Currency] ?? 1;
