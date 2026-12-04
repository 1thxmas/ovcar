# PLAN

Source of truth across sessions. Brief: docs/BRIEF.md. Update at every gate.

## Status
- Ship line 1: in progress
- Ship line 2: not started
- Ship line 3: not started

## Phases (ship line 1)
- [x] P0 skill check, BRIEF, PLAN, CLAUDE.md, memory/, skill stubs, Postgres up
- [x] P1 contracts + walking skeleton: schema, market config, money, ad-name grammar, Clock; ad URL → /go → lander → checkout → mock payment → attributed order
- [ ] P2 design foundation: skill invoked, deal once, docs/DESIGN.md, tokens, shell, shared components, first screen
- [ ] SL1-A lander engine, 25 JF + SV fixtures (de-DE), AT/CH locale transform, audit + mutants, Task 1 job
- [ ] SL1-B vault, redirects, browser profiles, traps 1–4, 9
- [ ] SL1-C grammar lint, minimal ingest parser, traps 6, 7, 8, 5
- [ ] SL1 screens: channel, Task 1 both arms + price edit, Pasti, Tvoj klik, admin visits
- [ ] SL1 resilience: loading/error states, /api/warm, /api/health, step retry, error card
- [ ] SL1 simulator core (store lens), 21 days JF breed campaign DE, seeded defects
- [ ] SL1 check:mobile, smoke, README v1, footer repo link
- [ ] SL1 tour (last; may slip to SL2 per brief)
- [ ] SL1 gate, fresh-eyes QA, `ship(1):` commit, ship report

## Decisions (brief intent over letter)
- D1 Next.js 16.5 App Router, TypeScript 6.0 (eslint-config-next caps TS <6.1; TS 7 has no JS API Next can use).
- D2 Driver: postgres.js through drizzle-orm/postgres-js with `prepare:false`, works on local PG16 and Neon's pooled (pgbouncer) URL. Migrations run by our own script with drizzle's migrator, so deploy needs no drizzle-kit at runtime.
- D3 Landers and the lander-side capture are a route handler that returns server-rendered HTML from one `renderLander()` function. The audit reads the same function's output, and trap drivers call the same handler. Landers load the skill's kit CSS as plain files from /public/assets (the skill's rule for framework builds).
- D4 All click-path handlers (/go, /s, lander, checkout order, sim shortener) are plain `(Request, Deps) => Response` functions. Next route files are thin wrappers. Traps and tests drive the same functions through an in-process router with per-host cookie jars, so no serverless function fetches itself.
- D5 "Live only through a passing audit" is enforced in the schema by a composite FK: markets(live_audit_run_id, live_audit_passed) → audit_runs(id, passed), with CHECK (status <> 'live' OR (live_audit_run_id IS NOT NULL AND live_audit_passed)). The service only sets live inside the audit transaction. The seed reaches live for DE/AT/CH by running the real audit.
- D6 Checkout takes no free text in SL1: a fixed demo buyer and a "test payment" button. Nothing a visitor types is stored, so nothing can be shown to others. Real visitor rows store ua_family and referrer host only, never IP.
- D7 Shadcn components are hand-written from the shadcn source pattern (Radix + cva). The shadcn CLI needs ui.shadcn.com, which this VM can't reach. Same components, no CLI.
- D8 `check:mobile` and smoke use puppeteer-core against the installed Chrome ($CHROME_PATH). One devDependency, no browser download.
- D9 Ad name `{ED}` is read as the editor's two-letter code; `{TYPE}` is the lander type (TSL in SL1).
- D10 Rate limit is an in-memory token bucket per instance keyed by a hash of IP+day; nothing persisted. Documented as best effort on serverless.
- D11 The visitor funnel `prijava` is a stream whose slot version targets the app path `/` instead of a lander (slot_versions has exactly one of lander_id / target_path).
- D12 Daily reset deletes synthetic rows, visitor-created jobs and price edits, restores the seed; real rows younger than 30 days survive it (the 30-day retention is the only rule for them).
- D13 Skill's static-export rule for Next.js does not apply: this app is dynamic (brief §4).

## Risks
- R1 Design gate as a Stop hook fires on `/`, whose brief-mandated first screen (hero plus start of message 1) breaks the skill's hero-alone rule. Plan: waivers with the brief as reason, max 5; stop and report if it blocks beyond rounds.
- R2 Parallel subagents in worktrees need their own databases (ovcar_a/b/c) and merges back; contracts frozen after P1.
- R3 Time to SL1. Order of cuts if late: tour, then traps 5–8 (brief allows).

## Ship log
