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
- [x] SL2-D Task 2 stack: customers in the order transaction, new_customer_only coupon, outbox → Klaviyo adapter + mock, segment, conditional email, by-hand CSV arm, report
- [x] SL2-E Task 3 stack: it.json + JF × 25 it-IT, translation pipeline (glossary, placeholders, residue, Italian claims lint), funnels/streams/ad names, market audit gates live, by-hand clone arm; config-only commit
- [x] SL2-F Meta lens: simulator lens, mock Graph (Insights wire format, several pulls a day), ingest (canonical purchase type, timezone, append-only), Rentgen data, CAPI builder + mock sink + pixel stub with shared event_id
- [x] SL2 main: /prva-dva-tedna, channel messages 2 and 3, Task 2/3 and Rentgen screens, nav, live Anthropic provider (LLM_MODE=live + ADMIN_TOKEN), tour with Rentgen step, SL1 leftovers
- [x] SL2 gate, design gate, fresh-eyes QA, `ship(2):` commit, ship report
- [x] SL3: /how, README v3 with integration matrix, Open Graph title and image, live:capi-test and live:klaviyo-check (written, not runnable from the VM), screens of every screen, SL2 open items closed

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
- Subagent decisions below were numbered D35+ by each agent; renumbered here: F → D35–D46, D → D47–D59, E → D60–D68.
- D35 (F) The canonical purchase type is `omni_purchase`, defined once in src/ingest/meta.ts; `purchase` and `offsite_conversion.fb_pixel_purchase` appear in the raw view only, marked not counted.
- D36 (F) The Meta lens is derived from the seed tables (ad_instances, ad_name_history, clicks with sub3, order_cause truth) with per-(ad, day) randomness from a seeded hash, so every pull agrees with every other.
- D37 (F) Lens model: inline_link_clicks = recorded × 1.05–1.25, clicks = inline × 1.4–1.9, landing_page_view = recorded × 0.78–0.92; spend restated +0.5–4 % until 36 h after the day closes; purchases on the account day of the click, 7d_click at 93/90/72 % (token/cookie/unattributed), else 1d_view at 60 % within a day; no row for a day without delivery.
- D38 (F) One ad account per seeded market, id `"8" + metaDatasetId.slice(1)` as a string; currency and timezone from market config.
- D39 (F) The CH value mismatch needs CH store orders: seedMetaLens writes a small CH campaign under `sim-{seed}-lens`, invisible to SL1 queries on `sim-{seed}`.
- D40 (F) Pulls: 08:00, 14:00, 20:00 UTC on the last three days for the last 7 account days, plus one whole-window pull: 10 pulls, about 4,300 append-only rows.
- D41 (F) Store rows join Meta days by the UTC range of the account day, never by UTC date; store orders sit on the account day of their attributed click (action_report_time=impression).
- D42 (F) The value check compares only ad-days where both sides count the same purchases and flags beyond 300 bp (per-order averages were too noisy: CH 9.4 % against a 10 % threshold).
- D43 (F) Gap split: view-through = Meta's 1d_view; evidence without click id = channel-level orders with Meta utm or referrer; unobservable = the remainder, so the parts always sum to the gap.
- D44 (F) CAPI and pixel send purchaseValue() as a decimal string with event_id = order.eventId; the sink keys on dataset + event_name + event_id, keeps the first arrival, counts the rest as deduplicated.
- D45 (F) Mock mode uses test code TEST00000. META_CAPI_MODE=test has no test-code variable yet, so the adapter refuses to construct and the send fails (no live path either way).
- D46 (F) Catch-all mock routes use `pathRoute(h)`; the in-process fetcher answers graph.facebook.com URLs from the mock, nothing leaves the process.
- D47 (D) placeOrder lives in src/orders/place.ts: one transaction holds the customer upsert and row lock, an idempotency recheck after the lock, cart, coupon decision and attempt row, order, customer update, events row and onOrderPaid.
- D48 (D) Customer status follows paid orders only (0 prospect, 1 first_time, 2+ rebuyer); refundOrder never touches the customer row, so a refunded-only buyer is a customer and the coupon stays closed to them (brief §8 decision).
- D49 (D) normEmail: trim, lowercase, drop a +tag from the local part.
- D50 (D) Checkout identity is a demo buyer id, never typed text (D6); an unknown coupon is stored as code "?".
- D51 (D) A rejected coupon places no order (422 coupon_rejected); its attempt and cart are kept. Reasons: ok, not_new_customer, unknown_code, expired, no_identity.
- D52 (D) Discounts: percent in basis points rounded half up, never above the subtotal; VAT split from subtotal − discount; total = subtotal − discount + shipping.
- D53 (D) Outbox payloads store the exact Klaviyo JSON:API request; the sender sends it as is.
- D54 (D) Klaviyo revision 2026-10-15; the adapter targets a.klaviyo.com through the Fetcher; KLAVIYO_MODE=live throws.
- D55 (D) The mock allows duplicate segment names like the vendor, so idempotent creation is the client's job; events dedupe on unique_id; over HTTP the mock is read-only.
- D56 (D) drainKlaviyo drains only klaviyo rows, so CAPI rows never burn attempts without a fetcher (now via `drainDestination`, D70).
- D57 (D) Each Task 2 run is its own synthetic world (simRunId t2-xxxxxxxx, emails scoped per run); reset deletes t2-% rows as housekeeping.
- D58 (D) The by-hand arm calls the same evaluateCoupon in hand mode and the same renderEmail without the condition; the CSV is built in memory at T0; nothing is written.
- D59 (D) The Task 2 report reads seed rows only: 24 shoppers plus the four demo buyers through placeOrder under `sim-task2`.
- D60 (E) A translated market is config (`derivesCopyFrom: {market, translate: true}`); Task 3 opens the first config that translates from a live market and is not seeded live, so src/ never names a market.
- D61 (E) Translation pipeline per block: same tokens, glossary keep/terms, no source letters and fewer than 2 source stopwords, target-language claims/price/token lint, breed_body ≤ 60 words; cached as translation:{hash} only without issues.
- D62 (E) Residue for a translated market = the source language's letters (config/copy-lint.json) plus the 3-stopword rule.
- D63 (E) Launch scope = every live source lander of the scope's products and types: JF TSL is 25 breeds + generic = 26; slugs stay, so hreflang pairs DE and IT.
- D64 (E) Task 3 by hand: the source page with only its copy swapped, no funnel, the source ad's /go, no market row; graded by the same runChecks; never persisted.
- D65 (E) Audit runs in a fixed 6 steps; go_live records the audit run pass or fail; a fail leaves the market as it was.
- D66 (E) Reset removes everything Task 3 created for the market (jobs, funnels, landers, prices, synthetic rows, audit runs, market row); real rows and the translation cache stay.
- D67 (E) Legal page keys stay impressum/datenschutz/agb; Italy gives them Italian titles and bodies.
- D68 (E) Italy: JF 36,90 € / 94,90 €, VAT 22 %, shipping 5,90 €, own pixel, dataset and Klaviyo list.
- D69 Checkout drains the order's own CAPI row right after payment and returns the pixel stub's parameters; the confirmation posts them to /api/mock/pixel, so the sink shows server + browser on one event_id. Buyer and coupon are selects (fixed buyers, known codes), and the idempotency key carries both.
- D70 drainOutbox claims a row (pending → sending) before sending; `drainDestination` drains one destination's rows. Caught by smoke: a double submit sent CAPI twice (memory/feedback_outbox_claim.md).
- D71 Tool screens never use Tailwind's `grid` class: the kit's unlayered 12-column `.grid` overrides it. They use `[display:grid]`; fact lists use `dl.facts`.
- D72 Task 2 runs both arms in one POST; each arm's button reveals its half of the same run.
- D73 /rentgen: marketer vs Rentgen is client state; ?m= picks the account, ?ad= opens the ad's days. AT has no Meta rows by design (D39 covers CH only) and says so.
- D74 Landers carry origin (seed | synthetic | real). Trap 9 writes its throwaway landers as synthetic; the Task 3 scope (fenced and by hand) reads seed only. Found by ship-2 QA: after "Poženi vse" the trap landers leaked into the Italy launch and its audit failed.
- D75 A demo buyer at checkout is a copy per checkout visit, replayed to its fixture state through the real order path on first use. Mia (bought after the list export) only exists inside the Task 2 story and is not offered at checkout. Found by ship-2 QA: buyers were global and got used up.
- D76 Rentgen leads with a verdict line (Meta vs store, any campaign whose value disagrees) in both views and, with no ?m=, opens on the first account that disagrees. A negative remainder reads "the store counts more".
- D77 Tour caption dwell is 7 s (about 75 s for the ten steps, under the 100 s acceptance); pausing keeps the counter on the step whose caption is shown.
- D78 A fenced job already done by someone else says so (shared demo state) and points at Ponastavi in ponovi.
- D79 The tour never resets Task 1 (state is shared); a fenced job already done is shown as it is, and the last step offers only Zapri.
- D80 Outbox claims carry a lease: sent_at holds the claim time while a row is sending; a row still sending after 5 minutes is re-queued with the lost attempt counted. insights_snapshots is append-only by trigger (UPDATE always refused; DELETE only of seed or synthetic rows, which the reset regenerates; TRUNCATE allowed).
- D81 Unknown task ids 404 from src/proxy.ts, which rewrites them to an unmatched path before rendering (the root loading boundary streams too early for notFound() to set the status).

## Risks
- R1 Design gate as a Stop hook fires on `/`, whose brief-mandated first screen (hero plus start of message 1) breaks the skill's hero-alone rule. Plan: waivers with the brief as reason, max 5; stop and report if it blocks beyond rounds.
- R2 Parallel subagents in worktrees need their own databases (ovcar_a/b/c) and merges back; contracts frozen after P1.
- R4 SL2 merge: D and F both touch the order path. Mitigated by D33; D owns placeOrder, F owns only its enqueuer/sender and the pixel stub handler.
- R3 Time to SL1. Order of cuts if late: tour, then traps 5–8 (brief allows).

## Ship log
- SL1 (2026-12-04): click path, nine traps, Task 1 both arms with price edit, Tvoj klik, visits list, resilience, mobile gate, README v1. pnpm gate PASS (77 tests), design gate PASS, QA two rounds (round 1: 1 blocker, 2 major fixed; round 2: 1 major fixed). Tour slipped to SL2.
- SL2 (2026-12-05): Task 2 (coupon fence, Klaviyo status and segment, outbox claim), Task 3 (Italy from config, audit-gated go-live, by-hand leaks), checkout demo buyers and codes, pixel+CAPI dedup, Rentgen, tour. pnpm gate PASS (120 tests), design gate PASS (round 3), QA two rounds (round 1: 1 blocker, 5 major; round 2: blocker and 3 majors fixed, shared state and phone tables partly fixed, 5 minors open). Open: tour resets Task 1 for everyone; a second Lena try returns the paid order silently; campaign ratio base differs from row totals; outbox rows stuck in sending after a crash; /kanal/4 answers 200.
- SL3 (2026-12-05): /how in nav, README v3 matrix, og title and image (/how has its own), live smoke scripts (exit 2 without keys, never run against real Meta or Klaviyo), 36 screens in docs/screens/all, outbox lease, append-only snapshots trigger, tour never resets Task 1, checkout retry as the same buyer, real 404 via src/proxy.ts, Slovenian copy review. pnpm gate PASS (135 tests), design gate PASS, QA one round (0 blockers, 1 major fixed: stale buyer label after retry; minors partly fixed). Open: summary total shows pre-discount amount; Task 3 audit details in English; ad names wrap mid-token at 1440; footer says "različica dev" on prod; 14 parallel agents hit the usage limit, code-review and a11y briefs never ran.
- SL3 pre-deploy fixes (2026-12-05): paid card shows total before discount, discount and total; audit checks named in Slovenian, English log lines marked as such; Task 1 notes that a page can fail both checks; ad names wrap only between tokens; footer reads the commit from git when Vercel's var is absent; tour dwell 8.5 s so it runs about 90 s as the button says; last "checkout" strings in Slovenian copy. pnpm gate PASS (135 tests).
