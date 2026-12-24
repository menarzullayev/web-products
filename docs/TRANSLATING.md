# How to translate a calculator page

Source: `apps/sunnycalculator/src/content/<id>/en.json`. Target: `apps/sunnycalculator/src/content/<id>/<lang>.json`. Example of a finished pair: `content/percentage/en.json` and `uz.json`. Terms already used on the site: `packages/ui/src/i18n/<lang>.json`.

1. Same keys, in the same order, same number of paragraphs and questions. Leave out `how.tex` and `example.values`: they stay in the English file.
2. Write what a good native writer would put on this page. Meaning exact, wording free. Use the terms that people in this language type into a search engine. No word-for-word constructions, no added claims, no advertising.
3. `{name}` stays unchanged and appears exactly as often as in English, in the same string. It is replaced by a formatted value (a number, money such as "20 000 so'm", a date, or an option label), so the sentence around it must be correct for any value: no case endings glued to it, no plural that depends on it. Good: "Срок, лет: {years}". Bad: "за {years} года".
4. `[[1234.5]]` and `[[$20000]]` stay unchanged and are used exactly as often in the page as in English. Never add or change a number. Other digits stay as in English; write a decimal number only inside `[[ ]]`.
5. Symbols from the formulas (P, r, n, x̄) stay in Latin letters.
6. `title` up to 65 characters, `description` 80 to 170, `name` up to 28, `tag` up to 48. Field labels and buttons as short as the English ones: they sit side by side on a phone. Long words must not be needed in `mode.*`.
7. Law, health and money statements keep exactly the same strength.
8. Check: `cd apps/sunnycalculator && npx vitest run -t "<id>"`: every test named `<lang>` passes. (Other languages are written in parallel; ignore their failures.)

| Language | Rules |
|---|---|
| es | International Spanish, neutral wording, no "tú" or "vosotros"; infinitive for buttons and steps ("Multiplicar...") ; « » quotes; "calculadora" |
| pt | Brazilian Portuguese; "você" is fine; infinitive or imperative for steps, one style per page; “ ” quotes |
| ru | "вы" in lower case; « » quotes; ё where it prevents misreading; steps in the imperative ("Умножьте..."); "калькулятор"; decimal comma only through `[[ ]]` |
| uz | Latin script with ʻ (U+02BB) in oʻ gʻ and ʼ (U+02BC) for tutuq; polite imperative ("koʻpaytiring"); everyday Uzbek words instead of Russian calques; when a suffix must follow a value, separate it with a space as in the percentage page ("{num} ning"); “ ” quotes |

## Terms

`apps/sunnycalculator/src/glossary/<lang>.json` holds about 120 terms with sources. Use `term` or one of `also`. `banned` words fail the unit test `glossary.test.ts`.

`search` is not translated: write the words people of that language type, 5 to 10 of them.

## Back-translation

Before a page is marked in `reviewed.json`, someone who has not seen the English text translates titles, labels and result texts back into English. A different meaning is corrected first.

## A new language

1. One entry in `LANGUAGES` in `packages/ui/src/languages.ts` (name, units, number format, currency).
2. Text files: `content/<lang>.json`, `content/<id>/<lang>.json` for every calculator, `packages/ui/src/i18n/{,panel.,consent.}<lang>.json`. Page addresses are the `slug` in these files.
3. Optional: `glossary/<lang>.json`. Pages stay noindex until they are listed in `reviewed.json`.
