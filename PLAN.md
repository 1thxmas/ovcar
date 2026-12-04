# PLAN

Source of truth across sessions. Brief: docs/BRIEF.md. Update at every gate.

## Status
- Ship line 1: shipped (see ship log); tour slipped to SL2
- Ship line 2: in progress (contracts frozen, D/E/F fanned out)
- Ship line 3: not started

## Phases (ship line 1)
- [x] P0 skill check, BRIEF, PLAN, CLAUDE.md, memory/, skill stubs, Postgres up
- [x] P1 contracts + walking skeleton: schema, market config, money, ad-name grammar, Clock; ad URL → /go → lander → checkout → mock payment → attributed order
- [x] P2 design foundation: skill invoked, deal once, docs/DESIGN.md, tokens, shell, shared components, first screen
- [x] SL1-A lander engine, 25 JF + SV fixtures (de-DE), AT/CH locale transform, audit + mutants, Task 1 job
- [x] SL1-B vault, redirects, browser profiles, traps 1–4, 9
- [x] SL1-C grammar lint, minimal ingest parser, traps 6, 7, 8, 5
- [x] SL1 screens: channel, Task 1 both arms + price edit, Pasti, Tvoj klik, admin visits
- [x] SL1 resilience: loading/error states, /api/warm, /api/health, step retry, error card
- [x] SL1 simulator core (store lens), 21 days JF breed campaign DE, seeded defects
- [x] SL1 check:mobile, smoke, README v1, footer repo link
- [ ] SL1 tour: slipped to SL2 (D24); Task 1 "Na roke" is the primary action
- [x] SL1 gate, fresh-eyes QA, `ship(1):` commit, ship report

## Phases (ship line 2)
- [x] SL2 contracts: migration 0001 (coupons, carts, coupon_attempts, outbox, mock_vendor, insights_snapshots), onOrderPaid hook, outbox drain with per-destination senders, Fetcher (in-process mocks), seed hooks
- [ ] SL2-D Task 2 stack: customers in the order transaction, new_customer_only coupon, outbox → Klaviyo adapter + mock, segment, conditional email, by-hand CSV arm, report
- [ ] SL2-E Task 3 stack: it.json + JF × 25 it-IT, translation pipeline (glossary, placeholders, residue, Italian claims lint), funnels/streams/ad names, market audit gates live, by-hand clone arm; config-only commit
- [ ] SL2-F Meta lens: simulator lens, mock Graph (Insights wire format, several pulls a day), ingest (canonical purchase type, timezone, append-only), Rentgen data, CAPI builder + mock sink + pixel stub with shared event_id
- [ ] SL2 main: /prva-dva-tedna, channel messages 2 and 3, Task 2/3 and Rentgen screens, nav, live Anthropic provider (LLM_MODE=live + ADMIN_TOKEN), tour with Rentgen step, SL1 leftovers
- [ ] SL2 gate, design gate, fresh-eyes QA, `ship(2):` commit, ship report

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
- D14 Attribution (B): last paid click, 7 days inclusive, signed token first. A token whose click is unpaid falls back to the cookie visitor's last paid click, then the token visitor's (reason click_token). An unfilled platform macro is stored as null. `mergeRawQuery` dedups on decoded keys and keeps incoming bytes.
- D15 Slots change only through `swapSlot` (close the open version, insert the next); stats key on slot_version_id. Traps run per-arm virtual clocks from SEED_EPOCH under one simRunId; the by-hand world lives in src/traps/handworld.ts, never in src/http.
- D16 Simulator (C): seed rows carry `sim_run_id = sim-{seed}` (dedup indexes treat NULL as distinct); row ids come from the seeded PRNG; ground truth is `truth` events. Seeded defects: an en dash in an ad name, a live ad renamed on day 9, an ACTIVE ad with zero spend, a breed slot swapped to the generic lander on day 12. Slot v1 is backdated to the window start; lander ids never change.
- D17 Ingest (C): Graph's `+0000` offsets accepted; not_spending cause checked as ad set inactive, budget 0, review feedback, 0 impressions. Trap ad ids derive from simRunId.
- D18 Audit (A): `collectAuditInput` snapshots through the real handlers, `runChecks` is pure over the snapshot, so each mutant is a pure function that flips exactly one check. Source residue = transform patterns (ß on de-CH) plus 3+ stopwords of another language.
- D19 Copy cache in `meta` as copy:{hash} over provider, provider version, prompt version and rendered prompt; reset keeps it. Price edit: integer minor units, ±30 %, a new price version; both counts are measured (rendered HTML and row fingerprints before and after).
- D20 Task 1 by hand: defects fixed by page position (no click token i%3==1, stale price i%4==2, price edit misses i%5==4) so every run tells the same story, graded by the same runChecks and the same chaos mutants. Computed, never persisted.
- D21 The price edit on the Task 1 screen toggles pack 1 between list and list +3.00, so repeated visitors never walk the price out of its bound.
- D22 Repo file reads go through `repoPath()` with a turbopackIgnore hint, so serverless tracing ships only config, fixtures and prompts.
- D23 Navigation shows built screens only (Kanal, Pasti). Rentgen, /how and /prva-dva-tedna join when their ship line passes. /obiski is reachable by URL only.
- D24 The tour slipped to SL2 (brief §3 allows it); the primary button is Task 1 "Na roke".
- D25 Landers inline Pfotik's own small stylesheet (fictional client's page, offline, no price); checkout uses the tool's tokens with a Slovenian Ovčar strip, summary in the market language from fixtures/checkout.json.
- D26 Admin: POST /api/admin/login compares the token in constant time and sets an HttpOnly SameSite=Strict cookie holding a MAC of it, never the token. Without ADMIN_TOKEN the visits list says it is off.
- D27 `pnpm gate` runs `next start` on its own port (3100) with shop and checkout on two origins (localhost and 127.0.0.1), so smoke exercises the cross-origin hop. Smoke and check:mobile write real-origin rows like a visitor; the 30-day purge handles them.
- D28 Trap "Poženi vse" runs three at a time.
- D29 The Task 1 grid links play the ad's own destination with the platform macros filled by sample ids (built as strings: 18 digits exceed a JS number) and a sample fbclid, so a reader's order shows ad-level attribution across the second origin. Labelled on screen as sample ids.
- D30 Rate limit buckets per route group (traps 45, task1 60, checkout 20, admin 20 a minute), so a Task 1 job's step calls never use up the traps' budget.
- D31 One order per checkout link: the idempotency key is the link's click ID, product and pack. "Tvoj klik" finds the order through the visitor's clicks, since a second checkout origin never sees the cookie.
- D32 SEED_VERSION sl1-2 (lander copy states the pack-1 price instead of "ab").

- D33 SL2 contracts: placeOrder calls `onOrderPaid(tx, ctx)` inside the order transaction; each destination has one enqueuer and one sender module (klaviyo, meta_capi), so D and F never edit the same file. Vendor adapters take a `Fetcher`; mock mode passes the /api/mock/* handler in-process (no self-fetch, D4).
- D34 A column named `at` trips the market-literal architecture test (Austria); timestamps get descriptive names (`attempted_at`).

## Risks
- R1 Design gate as a Stop hook fires on `/`, whose brief-mandated first screen (hero plus start of message 1) breaks the skill's hero-alone rule. Plan: waivers with the brief as reason, max 5; stop and report if it blocks beyond rounds.
- R2 Parallel subagents in worktrees need their own databases (ovcar_a/b/c) and merges back; contracts frozen after P1.
- R4 SL2 merge: D and F both touch the order path. Mitigated by D33; D owns placeOrder, F owns only its enqueuer/sender and the pixel stub handler.
- R3 Time to SL1. Order of cuts if late: tour, then traps 5–8 (brief allows).

## Ship log
- SL1 (2026-12-04): click path, nine traps, Task 1 both arms with price edit, Tvoj klik, visits list, resilience, mobile gate, README v1. pnpm gate PASS (77 tests), design gate PASS, QA two rounds (round 1: 1 blocker, 2 major fixed; round 2: 1 major fixed). Tour slipped to SL2.
