---
name: breed-landers
description: Create one lander, funnel and slot v1 per breed for a product in a market, from the breed dataset and copy fixtures.
---

# breed-landers

Runs Task 1 (the fenced job in src/jobs/task1.ts): SV × 25 breeds in the source market (the config
with `derivesCopyFrom: null`). Steps: validate_breeds, generate_copy (fixture provider, prompt
prompts/landers-tsl.v1.md, cached by content hash), lint_copy, create_landers (idempotent upserts),
build_tracking (adDestination() + ad names with the breed token), smoke_audit_1..5, finish.

## Run
```
pnpm db:migrate && pnpm db:seed --force     # once, dev DB from .env.local
pnpm tsx scripts/breed-landers.ts --reset   # --reset = resetTask1 first (Ponastavi in ponovi)
```
Prints each step with its time and log, then the grid: lander URL, ad name, ad destination.

## Adding copy
Copy lives in fixtures/copy/{PRODUCT}.{locale}.json, keyed by breed code from fixtures/breeds.json,
blocks headline, lede, breed_body (≤ 60 words), benefit_1..3, cta. Prices only as
`{{price:PRODUCT:PACK}}`. Claim words are in config/copy-lint.json; lint_copy fails the job on any.

## Proof
The script ends with "job done" and 25 rows marked `live` (every lander passed all 12 audit checks).
Tests: src/jobs/task1.test.ts (runs to done, rerun changes nothing, double submit no duplicates,
reset), src/landers/lint.test.ts (every fixture block lints clean).
