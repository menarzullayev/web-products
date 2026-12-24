# web-products

Monorepo for small, free, browser-only web tools.

## SunnyCalculator

https://sunnycalculator.pages.dev: 31 calculators in English, Spanish, Russian, Portuguese and Uzbek. Everything is calculated in the browser; pages also work offline.

| Folder | Holds |
|---|---|
| `apps/sunnycalculator` | the site: pages, texts, tests |
| `packages/calc` | formulas, numbers, units, expressions, graphs; checked examples |
| `packages/ui` | the interface, settings, search |
| `packages/themes` | ten themes |

```sh
pnpm install
pnpm turbo run typecheck test build
pnpm --filter @wp/sunnycalculator dev
```

Browser tests: `pnpm --filter @wp/sunnycalculator build:full`, then `pnpm --filter @wp/sunnycalculator e2e`. A push to `main` runs every check and then deploys; changes to documents only do neither. How to add a calculator: `docs/AUTHORING.md`. How to translate: `docs/TRANSLATING.md`.

## Notice

Copyright © 2026 Saidakbar Narzullayev. All rights reserved. The source code is public for reading only. Copying, modifying, publishing or using it in another product is not allowed without written permission.
