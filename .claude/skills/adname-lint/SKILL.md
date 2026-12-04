---
name: adname-lint
description: Lint ad names against the one ad-name grammar; print the exact reason and a suggested fix for each failure.
---

# adname-lint

Checks ad names against `{MKT}: {PROD} - {TYPE} - {BREED|ALL} - S{nnn} - H{nn} - {ED} - V{n}` using the
one grammar module (src/domain/adname.ts). Vocabulary comes from config/markets/*.json (markets, lander
types), config/products.json and fixtures/breeds.json, so a new market or breed needs no code change.

## Run

```
pnpm tsx scripts/adname-lint.ts "DE: JF – TSL - LAB - S014 - H03 - AB - V2" "DE: GF - TSL - LAB - S014 - H03 - AB - V2"
pnpm tsx scripts/adname-lint.ts --file names.txt
cat names.txt | pnpm tsx scripts/adname-lint.ts
```

Each failure prints `reason:` (the grammar's exact reason, e.g. `separator is U+2013 (typographic dash)`,
`unknown product code "GF" (known: JF, RU, SV)`) and `fix:` (a name that parses; a fix that swaps in
the nearest known code is marked "confirm it"). Exit code 1 on any failure, 0 when all pass.

## Proof

- src/domain/adname.test.ts: build/parse round-trip property test, en dash, unknown product.
- src/ingest/insights.test.ts: the same reason and fix land on the `wont_parse` flag at ingest.
- src/traps/t6.test.ts: trap 6, by hand (orders with no script or hook) vs fenced (lint + flag).
