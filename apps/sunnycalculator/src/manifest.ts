import type { Lang } from '@wp/ui/languages.ts';
import type { Category } from '@wp/calc';
import reviewed from './reviewed.json';

export interface Entry {
  id: string;
  category: Category;
  related: string[];
  /** Decisions about large sums: the page says that it gives no financial advice. */
  advice?: boolean;
}
const e = (id: string, category: Category, related: string): Entry => ({ id, category, related: related.split(' '), advice: ['loan', 'mortgage', 'compound-interest', 'savings-goal'].includes(id) });

/** The only place where a calculator is registered. Addresses come from `slug` in the text files. */
export const CALCULATORS: Entry[] = [
  e('percentage', 'math', 'discount fraction margin tip ratio grade'),
  e('basic', 'math', 'scientific percentage fraction average exponent unit-converter'),
  e('scientific', 'math', 'graphing basic exponent triangle standard-deviation fraction'),
  e('graphing', 'math', 'scientific basic exponent triangle area standard-deviation'),
  e('fraction', 'math', 'ratio percentage basic exponent average grade'),
  e('average', 'math', 'standard-deviation gpa grade percentage ratio basic'),
  e('ratio', 'math', 'fraction percentage average unit-converter margin basic'),
  e('exponent', 'math', 'scientific graphing fraction compound-interest volume area'),
  e('triangle', 'math', 'area volume scientific exponent ratio unit-converter'),
  e('area', 'math', 'volume triangle unit-converter exponent scientific ratio'),
  e('volume', 'math', 'area unit-converter triangle exponent fuel-cost scientific'),
  e('standard-deviation', 'math', 'average scientific grade exponent percentage basic'),
  e('unit-converter', 'math', 'area volume fuel-cost ratio basic time-duration'),
  e('loan', 'finance', 'mortgage compound-interest savings-goal salary percentage discount'),
  e('mortgage', 'finance', 'loan savings-goal compound-interest salary area sales-tax'),
  e('discount', 'finance', 'percentage sales-tax margin tip loan savings-goal'),
  e('compound-interest', 'finance', 'savings-goal loan mortgage percentage exponent salary'),
  e('savings-goal', 'finance', 'compound-interest salary loan mortgage discount date-difference'),
  e('salary', 'finance', 'savings-goal time-duration loan percentage mortgage sales-tax'),
  e('margin', 'finance', 'discount sales-tax percentage ratio compound-interest salary'),
  e('sales-tax', 'finance', 'discount margin tip percentage salary loan'),
  e('tip', 'finance', 'discount percentage sales-tax fuel-cost margin basic'),
  e('bmi', 'health', 'calorie age due-date unit-converter percentage date-difference'),
  e('calorie', 'health', 'bmi age unit-converter percentage due-date average'),
  e('due-date', 'health', 'age date-difference bmi calorie time-duration average'),
  e('age', 'everyday', 'date-difference due-date time-duration bmi calorie gpa'),
  e('date-difference', 'everyday', 'age time-duration due-date savings-goal salary unit-converter'),
  e('time-duration', 'everyday', 'date-difference salary age unit-converter fuel-cost average'),
  e('gpa', 'everyday', 'grade average percentage standard-deviation fraction age'),
  e('grade', 'everyday', 'gpa average percentage fraction standard-deviation ratio'),
  e('fuel-cost', 'everyday', 'unit-converter tip time-duration percentage discount ratio'),
];

export const LEGAL = ['privacy', 'cookies', 'terms'] as const;
export type LegalId = (typeof LEGAL)[number];

/** English is the source. Other pages stay noindex until a second model has reviewed them (reviewed.json). */
export const isReviewed = (lang: Lang, page: string) => lang === 'en' || (reviewed as Record<string, string[]>)[lang]?.includes(page) === true;
