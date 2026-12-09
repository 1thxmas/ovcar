# Ovčar (`ovcar`)

Internal tool for a fictional dog-supplement brand (Pfotik) that fences marketing requests
(25 breed landers, a new-customer discount, a new country) so they can't corrupt attribution.
Every guarantee ships with a "by hand" control arm that really runs and really fails.
Brief: docs/BRIEF.md (source of what gets built). Plan and decisions: PLAN.md. Rules: memory/.

## Commands
- `service postgresql start` then `pnpm db:migrate && pnpm db:seed`
- `pnpm dev` / `pnpm build && pnpm start`
- `pnpm test` (Vitest, needs Postgres; uses ovcar_test)
- `pnpm gate` = typecheck, lint, test, build, smoke, check:mobile
- `pnpm db:generate` after editing src/db/schema.ts (migrations are additive only)

## Invariants (each has a test; see memory/)
- Money is integer minor units + currency. Vendor decimals go through `parseDecimal`, never parseFloat.
- Time comes from an injected `Clock`; the simulator uses the seeded PRNG.
- A market is live only via a passing audit_run (schema FK + CHECK, and the service).
- Checkout links come only from `checkoutUrl()` and carry market + signed click token.
- Ad destinations come only from the URL builder; `/go` and landers capture the click server-side.
- Copy never holds a price literal; templates resolve price tokens at render.
- One ad-name grammar module builds, parses and lints. A live ad's name never changes.
- Every audit check has a mutant in src/chaos/ that a test proves it kills.
- No market code literal in src/ outside config, fixtures and tests (architecture test).
- No CAPI adapter without a test_event_code. No LLM call reachable anonymously.
- Every traffic row has origin seed|synthetic|real; reports read seed only.

## Where things live
- src/app: Next routes (thin). src/http: click-path handlers `(Request, Deps) => Response`.
- src/db: schema + client. config/markets/*.json: market config. src/domain: money, clock, prng, adname.
- src/landers: renderLander + templates. src/audit + src/chaos: checks and their mutants.
- src/traps: one definition per trap, shared by Vitest and the Run button. src/jobs: step runner.
- src/messages/sl.ts: every Slovenian UI string. fixtures/: copy and breed data.
- UI: shadcn-style components in src/components/ui on the tokens in src/app/globals.css (docs/DESIGN.md).

## Language
UI Slovenian (src/messages/sl.ts only). Code, commits, docs English. Lander copy in market locale
(de-CH: ss, never ß).

## Brief format for subagents
Four lines: Goal, Source, Don't, Proof. Saved in docs/briefs/.

## Next.js
This is Next 16.5. Read node_modules/next/dist/docs/ before using an API you aren't sure of.

## SL3 notes (one line per change; newest last)
- /how is the "how it was built" page; its text lives in sl.how and cites PLAN.md and docs/BUILD_LOG.md.
- Unknown /kanal/<task> ids 404 from src/proxy.ts (the root loading boundary streams too early for notFound()).
- Outbox rows carry a 5-minute lease (sent_at is the claim time while sending); requeueExpired() runs before each drain.
- insights_snapshots is append-only by DB trigger (migration 0003); only seed or synthetic rows may be deleted.
- META_CAPI_TEST_EVENT_CODE feeds the CAPI adapter in test mode; `pnpm live:capi-test` and `pnpm live:klaviyo-check` exit 2 without keys.
- The tour resets Task 1 when it starts (?tour=1), then reloads; `pnpm screens` captures every screen to docs/screens/all/.
- Parallel agents: give each its own files, no git, one shared dev server; the main thread merges, gates and commits.
