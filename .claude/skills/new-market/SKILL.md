---
name: new-market
description: Open a new market from config/markets/<code>.json: draft, translate the launch scope, audit, go live only on a pass.
---

# new-market

Runs Task 3 (the fenced job in src/jobs/task3.ts) for a market whose config has
`"seededLive": false` and `"derivesCopyFrom": { "market": <source>, "translate": true }`. Nothing in
src/ names the market: a new market is a config commit (it.json, its copy and glossary fixtures).

Steps: draft_market (market row as draft, prices), translate (the source market's live landers in
`launchScope`, through src/landers/translate.ts: glossary, placeholders kept, source-language residue,
claims and price literals linted in the target language, cached by content hash), create_landers
(landers, funnels, streams, slot v1), build_tracking (adDestination() + ad names), audit_1..6 (the
full market audit per lander), go_live (recordMarketAudit: live only on a pass, schema-enforced).
Then the by-hand arm: the source landers with translated text only, through the same runChecks.

## Run
```
pnpm db:migrate && pnpm db:seed --force       # once, dev DB from .env.local
pnpm tsx scripts/new-market.ts [CODE] --reset  # --reset = resetTask3 first (Ponastavi in ponovi)
```
CODE defaults to the first translated, not seeded market in config/markets.

## A new market needs
- config/markets/<code>.json: locale, currency, own pixel/dataset/Klaviyo list, legal pages in the
  market language, launchScope, prices for every product in scope.
- fixtures/copy/<PRODUCT>.<locale>.json (breed landers) and fixtures/copy/generic.<locale>.json (the
  generic lander): the fixture provider's translations. Breed slots ≤ 60 words, prices only as tokens.
- fixtures/glossary/<source-locale>.<locale>.json: `keep` names and `terms` source → target.
- config/copy-lint.json: claim stems and stopwords for the target language.

## Proof
The script ends with "job done", the live links, and the by-hand arm red with every leak named.
Tests: src/jobs/task3.test.ts, src/landers/translate.test.ts, tests/architecture.test.ts.
