# Ovčar: build brief (v2.1)

Save this brief verbatim as docs/BRIEF.md in your first commit. It is public and is rendered on /how.

## 1. Why this exists
This repo is a job application for an "AI builder" role at a D2C e-commerce company: dog supplements, seven EU markets with DACH as the core, a few people plus a fleet of agents, everything custom-built including their own attribution and tracking system. They ask for one thing: a link to something built with AI. The reader is the technical founder who built that system. He may open the link on his phone and give it two minutes, then read the repo. The demo has to show him that I know where ad-tech breaks and that I build infrastructure for it.

Their pain: marketing produces ideas faster than infrastructure absorbs them (25 landers by tomorrow, a discount only for non-buyers, a new country by Friday). Done by hand, each idea quietly corrupts attribution: a click ID lost on a redirect, a live ad renamed, a price hard-coded in 25 places, an Italian lander linking to the German checkout. Then spend is scaled on wrong numbers. What they want is a fence: invariants enforced by infrastructure instead of rules people must remember.

Ovčar (Slovenian for sheepdog; `ovcar` in code) is that fence, built as an internal tool for a fictional brand. It is not a rebuild of an attribution system and must not look like one. Attribution is deliberately simple (last paid click, 7-day window). The depth goes into guarantees.

One principle settles most tradeoffs: every guarantee ships with its control arm. For each trap and each task there is a "by hand" path that really runs and really fails beside the fenced path that passes. A green tick that has never been seen red proves nothing to this reader. One guarantee with both arms beats three with only the green one.

## 2. Environment and constraints
- Claude Code cloud session: fresh Ubuntu VM, Node 22, pnpm, PostgreSQL 16 installed but not running (`service postgresql start`), Docker, Chrome at $CHROME_PATH. Outbound network reaches package registries, GitHub, Docker Hub and Google Fonts only, so everything is verified against in-repo mocks. Git tags can't be pushed from here; mark ship lines with a `ship(N):` commit and a line in PLAN.md.
- Fictional brand "Pfotik" (working name). Products: JF Gelenk-Fit (joints), RU Ruhe-Zeit (calm), SV Senior-Vital. No real company, product, system or person names anywhere. Don't quote the job page; the only exception is the three channel messages in section 7, which echo its examples on purpose. No medical claims in copy (support and care wording, never heal, cure or prevent).
- All data is synthetic from one seeded simulator, with one exception: the visitor's own click (section 7).
- Zero-key mode is the default and the public deployment always runs in it. Real integrations switch on per env var. The Meta CAPI adapter refuses to construct without a test_event_code; there is no live-send path. No LLM call is reachable by an anonymous visitor.
- Public demo, no login. Visitors run jobs and traps against shared state; every job is idempotent, each task has "Ponastavi in ponovi", and a daily cron resets everything. Nothing a visitor types is persisted and shown to others. Rate-limit mutating routes. Live modes and the visits list need ADMIN_TOKEN.
- Markets DE, AT, CH are seeded live. IT does not exist until task 3 creates it.
- Language: everything shown in the app is Slovenian. Code, commits, README and docs are English. Lander and email copy is in market languages: de-DE, de-AT, de-CH (ss, never ß), it-IT.

## 3. Ship lines (the order of work)
The posting is live and they reply to applicants within 72 hours, so time to ship line 1 matters more than anything after it. A ship line is a deployable, submittable version. Reach each one in order. At each: run the full gate, run fresh-eyes QA (section 13), commit `ship(N): …`, write the ship report, and stop. I deploy and may submit before you continue.

After ship line 1 the app stays deployable at every commit that ends a phase: production build and smoke pass, migrations are additive, the seed is versioned, and an unfinished feature is not linked from navigation until its gate passes.

Ship line 1, traps and one task:
- walking skeleton (section 12, P1), then design foundation;
- simulator core with the store lens: ads, clicks, orders, ground truth; 21 days of a JF breed campaign in DE;
- lander engine (TSL type), the 25 seeded JF landers, SV fixtures in de-DE; AT and CH live with one generic JF lander each by locale transform;
- /go, /s, the click vault, checkout on a second origin when configured, mock payment, attributed order;
- the first screen and channel (section 7), Task 1 in both arms including the price edit;
- the Pasti screen: traps 1, 2, 3, 4 and 9 in both arms on scenario-local fixtures, then traps 6, 7, 8 and 5 in that order. A trap not built yet shows its title and "v naslednji različici", never a broken button;
- "Tvoj klik", resilience (section 11), the mobile gate (section 4), README v1 with its honesty sections, a footer link to the repo;
- the autopilot tour, last. If the tour and traps 5 to 8 are all that block the ship line, ship without them, make the Task 1 "Na roke" button the primary action, and start ship line 2 with them.

Ship line 2, all three tasks and the X-ray:
- customers, coupons, outbox, Klaviyo adapter and mock, Task 2;
- market drafts, translation pipeline, market audit, Task 3 (Italy launches with JF only; that scope lives in config);
- the simulator's Meta lens, mock Graph API, ingest, the Rentgen screen;
- CAPI payload builder, mock sink, browser stub with shared event_id;
- live Anthropic provider behind LLM_MODE=live plus ADMIN_TOKEN;
- the tour gains the Rentgen step; /prva-dva-tedna goes live.

Ship line 3, how it was built:
- /how, final README with the integration matrix, Open Graph title and image, live smoke scripts (`live:capi-test`, `live:klaviyo-check`; written but not runnable from this VM, say so), screenshots of every screen.

Stretch, in order, only after ship line 3: (S1) full reconciliation screen with bucketed gaps tested against ground truth; (S2) ClickHouse EventStore via Docker sharing the contract tests; (S3) Playwright with the installed Chrome plus a CI workflow adding WebKit; (S4) listicle and quiz lander types; (S5) Google-shaped fixture; (S6) email-hash stitching for returning visitors.

## 4. Design (hard gate)
Before building any UI, invoke the Claude Code skill named exactly `design-taste-frontend` and follow it for all frontend work. Check that it is available as the first action of the session, before PLAN.md. If it isn't, stop and tell me. Do not fall back to another design skill (not `frontend-design`, not anything else) and do not continue without it. Don't modify the skill's files.

The skill is made for company sites and landing pages and declares dashboards, data tables and multi-step forms out of scope, redirecting to a real design system. Follow that redirect; it is part of following the skill.
- Full skill treatment: consumer landers, the front door `/`, `/how`, `/prva-dva-tedna`.
- shadcn/ui on Radix with Tailwind v4 and lucide icons, under the skill's typography, colour, copy and anti-slop rules: Pasti, task and job screens, Rentgen, checkout, admin. No chart library in core.
- One token source: take the skill's palette and type pairing as CSS variables and map shadcn's theme variables onto them.
- The skill may prescribe static export for Next.js. This app is dynamic, so that doesn't apply; note it.
- Offline assets only. If it wants photographs it can't fetch, go type- and colour-led. Never hotlink, never fake a photo.

The finish gate. Reported behaviour, verify by reading the skill: dealing tokens arms a gate in the project folder, and the gate runs as a Stop hook, bounded at three rounds and five waivers.
- Read how it is armed, scoped and disarmed before dealing anything. Deal once, in P2.
- Run the checker and gate deliberately at design gates (end of P2 and each ship line), aimed at the full-treatment routes.
- Never let the gate drive edits to tool screens. If it fires on them, spend a waiver with the reason "out of the skill's scope; design system used" and move on.
- If it blocks a stop beyond its documented rounds, or for something no waiver covers, stop and tell me instead of iterating. Log every gate run in docs/BUILD_LOG.md.
- UI subagents receive docs/DESIGN.md and invoke the skill for its rules. They never deal and never run the gate.
Write the design read, dials, tokens, waivers and conflicts with this brief to docs/DESIGN.md. On what gets built this brief wins; on how it looks the skill wins.

Mobile is the primary viewport: the reader may arrive from a notification inside an in-app browser. `pnpm check:mobile` runs headless Chrome against the production build at 390×664 and 390×844 and fails the gate unless:
- no route scrolls horizontally at page level;
- `/` at 390×664 shows the headline, framing line, primary button and the start of message 1 without scrolling;
- primary tap targets are at least 44 px;
- tool tables collapse to stacked rows or scroll inside their own container;
- screenshots of `/`, Pasti, the Task 1 flow, a lander, checkout and an error state are saved to docs/screens/mobile/, and you have looked at them.
Nothing may depend on third-party cookies or pop-ups.

## 5. Stack (decided)
- Current stable Next.js App Router, TypeScript strict, pnpm, Zod at every boundary, Vitest.
- Postgres through Drizzle, with one driver that works against local Postgres 16 and Neon's pooled URL. Node runtime only for anything that touches the database.
- Money is integer minor units plus currency. Vendor string decimals go through a decimal parser, never parseFloat.
- All time goes through an injected Clock. The simulator uses a seeded PRNG.
- Vendor adapters (Meta Graph Insights, Meta CAPI, Klaviyo, Anthropic) are always the real client code. Zero-key mode swaps the transport: mock servers speaking each vendor's wire format are mounted under /api/mock/* and callable in-process, so a serverless function never fetches itself.
- Events sit behind an `EventStore` interface of about six named queries. Postgres is core, ClickHouse is stretch. Record why: clicks, orders and coupons are OLTP and stay in Postgres regardless; the event log and insights snapshots are the OLAP part where ClickHouse belongs; one database keeps the path to a public link short.

## 6. Data model
Key fields only; add what you need. Every traffic row carries origin (seed | synthetic | real); reports read seed only.
- markets: code, status (draft|live), locale, currency, hosts[], path_prefix, vat_rate, meta_pixel_id, meta_dataset_id, klaviyo_list_id, legal, derives_copy_from, launch_scope. Seeded from config/markets/*.json. Live is reachable only through a passing audit_run (enforce in the service and the schema).
- products; prices (market, product, pack, amount_minor, valid_from; versioned); coupons (code, rule new_customer_only, type, value, window).
- breeds; landers (market, product, type, breed, slug, source_lander_id); copy_blocks (lander, key, text, content_hash, source fixture|live, prompt_version, lint_status).
- funnels; streams; slot_versions (stream, slot_no, version, lander_id, valid_from, valid_to; immutable); shortlinks.
- visitors; clicks (visitor, ts, market, funnel, slot_version_id, fbclid, gclid, gbraid, wbraid, ttclid, msclkid, utm_*, sub1..sub5, fbc, fbp, landing_url, referrer_host, ua_family, origin, sim_run_id).
- customers (email_norm, paid_orders_count, first_order_at, status prospect|first_time|rebuyer); carts; orders (market, currency, subtotal/discount/vat/shipping/total minor, coupon, status, attributed_click_id, attribution_reason, event_id); coupon_attempts.
- outbox (destination, kind, payload, dedup_key unique, status, attempts, response).
- ad_instances (ad_id, creative_key, parsed, parse_status, effective_status, created_time); ad_name_history.
- insights_snapshots (level, object_id, date, fetched_at, payload; append-only).
- events; flags; jobs and job_steps (unique job+step key); audit_runs; trap_runs.

## 7. What he sees
All strings live in src/messages/sl.ts, flagged for my proofreading. Use the strings below verbatim. For anything else you write in Slovenian:
- informal singular address, short sentences;
- ad-tech terms as the trade says them (click ID, lander, checkout, funnel, ROAS, pixel);
- no first-person past or conditional, because those forms are gendered;
- no noun that must agree with a variable number: write "oznaka: število";
- never "impossible" or "guaranteed"; say a test catches it.

First screen, before any click, and nothing else above the fold:
- wordmark "Ovčar", badge "demo · izmišljeni podatki";
- H1 "Tri prošnje iz marketinga. Dva načina, kako jih izpeljati.";
- sub-line "Na roke se sledenje tiho pokvari. Tukaj vsako tako napako ujame test.";
- framing "Demo ob prijavi: interno orodje za izmišljeno znamko. Vsi podatki so sintetični, razen tvojega klika.";
- one primary button "Pokaži mi · 90 s";
- the start of message 1 with its two buttons.
It renders with no database call. Open Graph title and image carry the same headline.

Channel #dev-marketing, messages verbatim, each with buttons "Na roke" and "Prevzamem":
1. Tine (Meta media buyer), 23:47: "Radi bi kampanjo s 25 različnimi landerji. En lander na pasmo. Se da?"
2. Neža (e-mail), 10:12: "A lahko v mailu pokažemo popust samo tistim, ki še niso kupili? Stalne stranke ga ne smejo videti."
3. Tine, 16:30: "Odpiramo Italijo. Do petka rabimo vse landerje in kampanje v italijanščini."
A message whose task is not built yet shows no buttons and the label "v naslednji različici".

Other fixed strings:
- navigation: "Kanal", "Pasti", "Rentgen", "Kako je nastalo";
- arms: "Na roke" and "Z ograjo";
- outcomes: "Nakup brez oglasa" and "Nakup pripisan oglasu";
- states: "Poskusi znova", "Nadaljuj ročno", "Ponastavi in ponovi", "Budim bazo …", "Ta korak ni uspel. Nič ni izgubljeno, lahko ga ponoviš."
- trap titles 1 to 9: "Skok na checkout v in-app brskalniku", "UTM brez click ID-ja", "Skrajšana povezava", "Nakup tri dni pozneje", "Preusmeritev odreže gclid", "Ime oglasa, ki ga parser ne prebere", "Preimenovan živ oglas", "Naložen, a ne porablja", "Zamenjan lander v testu".

Autopilot tour. "Pokaži mi · 90 s" (also `?tour=1`) runs the path hands-free using the real jobs.
- A tour is data: ordered steps of route, target (a data-tour id), action, caption key and a done-when predicate on real job or trap state.
- The driver navigates, scrolls the target into view, calls the same handler a tap would, and waits for done-when. No fixed timers, except a minimum caption dwell of 2.5 s and a per-step timeout of 20 s.
- It starts by resetting Task 1. Script for ship line 1: Task 1 by hand, audit red, take it, 25 live, one price edit, trap 3 in both arms, trap 4 in both arms, end. Ship line 2 appends the Rentgen toggle.
- A caption bar is fixed at the bottom with pause, skip and exit. Respect prefers-reduced-motion. No audio.
- If a step fails, the tour stops on the error card with "Poskusi znova" and "Nadaljuj ročno".
- Acceptance: a headless run at 390×664 on a warm database completes in under 100 s and saves one screenshot per step.
Captions, verbatim:
 a. "Tine želi 25 landerjev. Najprej na roke."
 b. "25 kopij. Brez click ID-ja: {n}. Stara cena: {m}."
 c. "Zdaj isto prek infrastrukture: ena predloga, 25 pasem iz podatkov."
 d. "Cena se spremeni enkrat. Vseh 25 strani jo prevzame samo."
 e. "Past 3: skrajšana povezava. Na roke se click ID izgubi že pri prvi preusmeritvi."
 f. "Z ograjo ga preusmeritev prenese naprej."
 g. "Past 4: nakup tri dni pozneje v Safariju. Piškotka ni več."
 h. "Click ID je shranjen na strežniku. Nakup je pripisan oglasu."
 i. "Rentgen: ista vrstica, kot jo vidi marketing in kot jo vrne API."
 j. "To je vse. Od tu naprej klikaj po svoje."

"Tvoj klik". My application link is `/s/prijava`, which redirects through `/go/prijava` to `/`. When a real visitor arrives, a small card shows their own click: the hops taken, referrer host, browser family, whether a platform click ID was present, and that the ID is stored server-side. If they go on to place a test order, the card shows it attributed to their click. Store no raw IP, keep real rows 30 days, and say on the card what is stored and that this is the only real data in the demo ("Edini pravi podatek v tem demu."). An ADMIN_TOKEN-gated list shows me real visits.

/prva-dva-tedna renders content/prva-dva-tedna.sl.md, which you create with exactly this text and do not rewrite:
 # Prva dva tedna: domneve in vprašanja
 Vidim samo vašo objavo za delovno mesto. Vse spodaj so domneve od zunaj. Vprašanja so pomembnejša od načrta.
 ## Načrt
 - Teden 1: branje, ne pisanje. Pot enega klika od oglasa do naročila v vašem sistemu, z vsemi preusmeritvami, in seznam mest, kjer se click ID lahko izgubi.
 - Teden 1: en preverjevalnik pred objavo. Ime oglasa in ciljni URL gresta skozi lint, preden gre oglas v živo.
 - Teden 2: ena ponovljiva naloga kot ukaz. Najverjetneje nov trg ali serija landerjev, odvisno od tega, kaj marketing največkrat prosi.
 ## Vprašanja
 - Kje se danes izgubi največ click ID-jev: preusmeritve, in-app brskalniki ali skok na checkout?
 - Kaj je pri vas vir resnice za ceno in ponudbo in kdo ga sme spreminjati?
 - Kolikšen del razlike med Meto in trgovino danes znate razložiti in kolikšen ostane nepojasnjen?
 - Katero ročno opravilo marketingu vzame največ ur na teden?
 - Kaj se je nazadnje pokvarilo v produkciji in kako ste to opazili?

## 8. The three tasks
Jobs run as idempotent steps pumped from the client, and every step streams its log. In fixture mode a job finishes in about 15 seconds. The by-hand arm is computed and shown, never persisted.

Task 1, SV × 25 breeds in DE.
- Fenced job: validate the breed dataset; generate copy per breed (parallel, cached by content hash); lint claims and price literals; create lander, funnel and slot v1 per breed; build tracking URLs and ad names carrying the breed token; smoke-audit each lander; finish on a grid of 25 live links.
- Result: one bounded price edit updates every lander and the checkout while touching no lander record ("Urejenih landerjev: 0. Posodobljenih: 25."). Copy never contains a price literal; templates resolve price tokens at render. A breed table from the seeded JF history shows which breed sells.
- By hand: 25 cloned pages with injected defects (missing click token, stale price), run through the same audit, red with specifics.

Task 2, discount only for people who haven't bought.
- Fenced: on order paid, the customer row updates in the order transaction. The outbox then sends Klaviyo a profile upsert (customer_status, paid_orders_count, first_order_at) and a Placed Order event. A segment is defined on the property and created idempotently. The email block is conditional on the property. Checkout validates a new_customer_only coupon server-side by normalised email inside the transaction.
- Screen: the same email rendered for a prospect and a rebuyer side by side; the rebuyer's coupon attempt rejected with its reason; then an order placed as the prospect flips the status, drops them from the segment, and a second attempt fails. A small report shows redemptions, new customers, discount cost, and blocked attempts with what they would have cost.
- By hand: a CSV export from T0, the coupon in every email, a checkout that accepts any valid code. A customer who bought at T1 still receives and redeems it.
- Record the decision that a customer whose only order was refunded still counts as a customer.

Task 3, open Italy.
- Fenced: draft the market from config/markets/it.json; translate the live DE landers in its launch scope through the pipeline (glossary, placeholders preserved, source-language residue check, claims lint in Italian); create funnels, streams and IT ad names; run the market audit. Only a pass sets the market live.
- By hand: clone the DE landers with translated text only and run the same audit. It goes red and lists every leak.
- The commit that adds it.json and its fixtures touches nothing under src/. Show that diffstat on /how.
- AT and CH derive from de-DE by locale transform (CH: ß to ss, CHF, own prices, VAT and legal), not by retranslation.

Market audit, per lander, from server-rendered HTML:
- internal links stay inside the market;
- every checkout link comes from the single `checkoutUrl()` builder and carries market and click token;
- prices equal the market's price list in its locale format;
- lang and hreflang are set, and pixel and dataset IDs belong to the market;
- no unresolved tokens and no source-language residue;
- funnel and slot exist, and the tracking URL redirects to this lander;
- legal pages exist;
- a synthetic click-to-order run attributes to this market with the right CAPI currency and Klaviyo list;
- the market's ad names parse.
Every check has a mutant in src/chaos/ that it must catch, and a test asserts a kill for each. The by-hand buttons reuse those mutants.
Architecture test: no market code literal in src/ outside config, fixtures and tests.

## 9. Click path and the nine traps
Path: an ad destination is always `/go/{funnel}?sub1={{campaign.id}}&sub2={{adset.id}}&sub3={{ad.id}}&sub4={{ad.name}}&sub5={{placement}}`, and the platform appends its click ID. `/go` then:
- records the click server-side and mints our own click ID even when the platform's is missing;
- sets an HttpOnly visitor cookie;
- picks the lander from the stream's current slot version;
- redirects with every incoming parameter intact.
Landers hit directly do the same capture. `/s/{code}` merges incoming parameters into the target and records the hop. Checkout sits on a second origin when CHECKOUT_ORIGIN is set and resolves the signed click token from the URL.

Scenarios live in src/traps/ as one definition each, used by Vitest and by the "Run" button. One request per scenario, three at a time. They drive the same route handlers as real traffic through synthetic browser profiles, with one cookie jar per host:
- chrome-desktop;
- safari-itp, which caps script-set cookies at 24h when the landing URL carried a click ID, else 7 days;
- ig-inapp-ios, whose handoff to the system browser drops all cookies.
They use a virtual clock and write origin=synthetic rows. Each returns both arms and its evidence (the visitor timeline and rows written), shown in a drawer. Flags raised by traps 5 to 8 are listed on the same screen.

1. Cross-domain in an in-app browser. By hand: click ID only in a lander-origin cookie, so the order on the checkout origin has no ad. Fence: server-side vault plus the signed token in every checkout URL. Assert the order carries the original click at ad level.
2. UTMs without a click ID. By hand: a UTM-only destination attributes to a channel, never an ad. Fence: destinations come only from the URL builder, a lint rejects anything else, and `/go` mints its own ID. Assert ad-level attribution and fbc built as `fb.1.{ms}.{fbclid}`.
3. A shortener hop. By hand: `/sim/shortener` redirects without the query. Fence: `/s/{code}`. Property test: any parameter set survives every redirect we own, byte for byte, including awkward encodings.
4. Purchase three days later on Safari. By hand: a script-set cookie is gone, so the order is unattributed. Fence: server-set cookie plus vault. Assert at +3 days on the virtual clock.
5. gclid stripped by a redirect. By hand: a hop that whitelists parameters drops gclid, gbraid and wbraid; the platform fixture still reports the conversion, and the store sees a Google order with no campaign. Fence: preserved parameters plus a monitor on the share of Google-sourced orders with no click ID. Assert the flag in one arm and its absence in the other.
6. An ad name the parser can't read. One grammar module produces the builder, parser and linter (round-trip property test). Ad: `{MKT}: {PROD} - {TYPE} - {BREED|ALL} - S{nnn} - H{nn} - {ED} - V{n}`. By hand: an en dash or an unknown product code gives orders with no script or hook. Fence: lint with the exact reason and a suggested fix; ingest flags `wont_parse`.
7. Renaming a live ad. By hand: grouping by name splits history into two rows. Fence: ad_id (sub3) identifies the instance and the parsed name is the creative key. A rename raises `renamed_live_ad`, name history is kept, and the report shows healed and as-reported. Don't key on ad_id alone: one creative in several ad sets has several ad_ids and must still aggregate by name.
8. Uploaded but not spending. By hand: the status says ACTIVE. Fence: ACTIVE, older than 48h, zero spend raises `not_spending` with a likely cause from the fields available.
9. Swapping a lander in a slot. By hand: stats keyed by stream and slot merge old clicks into the new lander. Fence: immutable slot versions; a swap creates a new version. Assert counts on both sides.

## 10. Numbers
Simulator. One seeded world with causal ground truth, kept small (seed under 60 seconds on Neon). Two lenses read it: the store's own clicks and orders with realistic loss (ship line 1), and a mock Graph API in the Insights wire format with several snapshots per day so restatement is real (ship line 2). Seed these defects: an ad with an en dash, a renamed live ad, an ACTIVE ad with zero spend, a swapped slot, and one CH campaign whose reported purchase value disagrees with the store's. Don't over-model.

Ingest. Snapshots are append-only. Choose the canonical purchase action type in exactly one place, because purchase, omni_purchase and offsite_conversion.fb_pixel_purchase describe the same conversions. Convert the account timezone to store time before any join by day. META_GRAPH_VERSION defaults to v26.0.

Rentgen. The same rows in two views.
- Marketer view: rounded spend, link clicks, purchases, ROAS.
- Rentgen view: the exact request and raw JSON, annotated with:
  - spend as a string, and how much it was restated between pulls;
  - clicks vs inline_link_clicks vs landing_page_view vs clicks we recorded;
  - purchases split 7d_click and 1d_view;
  - maturity (with the default report time, website purchases land on the impression day, so recent days keep growing for a week);
  - reported value over spend next to the store's value;
  - the parsed name tokens.
- A store column splits the gap three ways using only what a real store can observe: view-through, platform evidence without a click ID, and a remainder named honestly as unobservable.

Purchase value. One function, `purchaseValue(order)`: net of VAT, after discount, excluding shipping, in order currency. The browser stub and CAPI both use it and share an event_id. The public demo loads no real pixel; a stub posts to the mock sink so dedup is visible.

Copy pipeline. Prompts are versioned in prompts/; output is schema-validated and cached by content hash. The fixture provider reads copy you write in this session: JF and SV × 25 breeds in de-DE and JF × 25 in it-IT, with breed slots of 60 words or fewer.

## 11. Resilience
A step failing in front of the reader must look handled.
- `/` paints from static content and calls /api/warm on load. Database-backed panels show a skeleton with "Budim bazo …".
- Every route has loading and error states, plus a global error boundary. An unseeded or unreachable database gives a plain message. Never a blank screen or a raw stack trace.
- Step contract: idempotent on the job+step key, 8 seconds at most, explicit maxDuration. The client retries twice with backoff, then shows the error card with the step log and "Poskusi znova". Completed steps stay completed.
- /api/health reports database, seed version, integration modes and commit. The footer shows commit and modes.
- Tests: a step killed mid-job recovers on retry; a double submit creates nothing twice; the error card is screenshotted at 390.

## 12. How the work is done (part of the deliverable)
- PLAN.md first: ship lines, phases, checkboxes, risks. It is the source of truth across sessions and context compaction; update it at every gate.
- CLAUDE.md, 60 lines or fewer: what this is, commands, the invariants that must never break, where things live, the brief format, pointers to docs/BRIEF.md and memory/.
- memory/: `feedback_*.md` and `project_*.md`, 15 lines or fewer each: the rule, why, the test or lint that enforces it, and `source: brief | agent-caught | human-review`. Seed it from this brief (money is never a float; a live ad's name never changes; no CAPI without a test code; every check has a mutant; no market literals in code). Add an agent-caught file only when something really went wrong and you fixed it, citing the commit and the regression test. Don't invent incidents. Human-review files come only from notes I give you.
- .claude/skills/: `new-market`, `breed-landers`, `tracking-audit`, `adname-lint`. Each is a short, real SKILL.md that drives repo scripts and states its proof. Run each once and paste the output into docs/BUILD_LOG.md.
- Subagent briefs have four lines (Goal, Source, Don't, Proof) and are saved in docs/briefs/.
- docs/BUILD_LOG.md: per phase, what was built, how it was split, what failed, how it was caught. Facts only.

Gate: `pnpm gate` = typecheck, lint, test, production build, smoke against the build, `check:mobile`. One commit per phase.
- P0. Skill check, docs/BRIEF.md, PLAN.md, CLAUDE.md, memory/, skill stubs, Postgres up.
- P1. Contracts and a walking skeleton: schema, market config, money, ad-name grammar, Clock; one ad URL through /go, one unstyled lander, checkout, mock payment, an attributed order. Nothing runs in parallel before this passes.
- P2. Design foundation in the main thread: invoke the skill, deal once, docs/DESIGN.md, app shell, tokens, shared components, the first screen.
- Then per ship line, parallel subagents on frozen contracts while the main thread builds screens.
  - Ship line 1: (A) lander engine, fixtures, audit, mutants, Task 1 job; (B) vault, redirects, profiles, traps 1 to 4 and 9; (C) grammar, minimal ingest parser, traps 6, 7, 8 and 5.
  - Ship line 2: (D) Task 2 stack; (E) Task 3 stack; (F) Meta lens, mock Graph, ingest, Rentgen data.
  Verify what subagents report before building on it.

Don't stop to ask unless the design skill is missing, a constraint in section 2 can't be met, the design gate blocks as described in section 4, or an action is irreversible. Otherwise decide, note it in PLAN.md, and continue until the next ship line.

## 13. Fresh-eyes QA (at every ship line)
Spawn a subagent that has seen nothing of the build, with this brief:
- Goal: act as the reader on a phone. Using only the README and the URL, walk the two-minute path and report what is broken, confusing, slow or overclaiming. Say what you think this product is after five seconds on the first screen.
- Source: README.md and the URL only (QA_URL if set and reachable, otherwise the local production build), in headless Chrome at 390×664 and 1440×900.
- Don't: read src/, PLAN.md, the build log or tests; fix anything; guess at intent; skip a step because it looks fine.
- Proof: docs/qa/ship-N.md listing each issue with severity, step, expected, seen and a screenshot path, plus one screenshot per step and any Slovenian string that reads wrong.
Fix every blocker and major issue, rerun once (two rounds at most), and log the outcome.

## 14. Honesty, README, deploy
Write for a reader who has built this for real.
- Every integration shows a mode badge. Synthetic visitors and modelled browsers are labelled wherever their results appear.
- README, in English:
  - a two-minute walkthrough (screen, tap, what it proves);
  - "Real vs simulated";
  - "What this does not prove", stating at least: no real traffic beyond the visitor's own click; browser behaviour is modelled from my reading of ITP and in-app browsers and was not run on devices; vendor adapters are verified only against in-repo mocks unless the matrix says otherwise; CAPI dedup is shown against a mock sink, not Meta; nothing here ran at production scale; attribution is last-click by design;
  - an integration matrix (adapter, verified against mock, verified live: leave the last column for me);
  - decisions and tradeoffs; run and deploy steps.
- /how renders docs/BRIEF.md, CLAUDE.md, the skills, memory/, PLAN.md and BUILD_LOG.md, the Italy diffstat, and a "who did what" table. You fill the agent rows. Human rows come from content/human.md, which I write; render nothing for rows I haven't filled.
- .env.example with a comment per variable: DATABASE_URL, APP_SECRET, ADMIN_TOKEN, CRON_SECRET, SHOP_ORIGIN, CHECKOUT_ORIGIN, REPO_URL, QA_URL, LLM_MODE, ANTHROPIC_API_KEY, ANTHROPIC_MODEL (default claude-sonnet-5-5), META_INSIGHTS_MODE, META_ACCESS_TOKEN, META_AD_ACCOUNT_ID, META_GRAPH_VERSION, META_CAPI_MODE (mock|test), META_DATASET_ID, META_CAPI_TEST_EVENT_CODE, KLAVIYO_MODE, KLAVIYO_API_KEY, KLAVIYO_REVISION, EVENT_STORE, CLICKHOUSE_URL.
- `vercel-build` runs migrations and an idempotent, versioned seed. vercel.json holds the daily reset cron. Without CHECKOUT_ORIGIN the cross-origin hop exists only in the synthetic profiles; say so on the Pasti screen.

Ship report (your final message at each ship line): what is done and not done against the ship line, gate output, QA summary, anything you could not verify, exact deploy steps, and what the next session starts with.
