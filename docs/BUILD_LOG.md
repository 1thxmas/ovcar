# Build log

Facts only, per phase: what was built, how it was split, what failed, how it was caught.

## P0 (main thread)
- Confirmed `.claude/skills/design-taste-frontend/SKILL.md` exists. Saved the brief verbatim to docs/BRIEF.md.
- PLAN.md (decisions D1–D13), CLAUDE.md (44 lines), memory/ seeded from the brief (6 files), four repo skill stubs.
- Postgres 16 started; roles and databases `ovcar`, `ovcar_test` created. Next 16.5, TypeScript 6.0.3 (eslint-config-next caps TS below 6.1).

## P1 (main thread): contracts and walking skeleton
- Schema (src/db/schema.ts, one migration). Market config (config/markets/*.json, Zod), money, Clock, PRNG, ad-name grammar, job runner.
- Click path as plain handlers: /go, /s, lander (server-rendered HTML), legal pages, POST /api/checkout with mock payment. Next route files are thin wrappers.
- In-process router plus a synthetic browser with one cookie jar per host.
- Seed: DE, AT, CH with one generic JF lander each (AT/CH by locale transform from config), funnels, the `prijava` funnel and shortlink. Each market goes live only by passing the lander audit; the schema enforces it.
- Proof: tests/skeleton.test.ts drives ad URL → /go → lander → checkout on a second origin → order attributed at ad level with fbc `fb.1.{ms}.{fbclid}`. Real HTTP check against `next start` with CHECKOUT_ORIGIN on 127.0.0.1: token order attributed (ad), tokenless order unattributed.
- Caught by the architecture test on first run: market literals in src/ (locale transform names in src/landers/locale.ts, a de-DE fallback in the breed-name lookup, a hard-coded filter in the seed). Fixed by moving transforms to config/locale-transforms.json and adding `seededLive` to market config.
