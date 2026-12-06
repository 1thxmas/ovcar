# Ovčar

An internal tool for a fictional dog-supplement brand, Pfotik. Marketing asks for things faster than the
tracking can absorb them: 25 landers by tomorrow, a discount for new customers only, a new country by Friday.
Done by hand, each request quietly breaks attribution (a click ID lost on a redirect, a price pasted into 25
pages, a live ad renamed). Ovčar puts a fence around those requests: the invariants live in code, schema and
tests, not in rules people have to remember.

Every guarantee comes with a "by hand" arm (*Na roke*) that really runs and really fails, next to the fenced
arm (*Z ograjo*), and both are judged by the same audit. The UI is in Slovenian; code and docs are in English;
lander copy is in the market language (de-DE, de-AT, de-CH with ss, never ß).

This is version 3 (ship line 3): the click path, nine traps, all three tasks, the Rentgen screen, a
90-second tour, and `/how`, the page on how it was built.

## Two-minute walkthrough

1. **`/`**. The first screen states the job and shows message 1 of the team's channel: a media buyer asks
   for 25 landers, one per breed, with two buttons, *Na roke* (by hand) and *Prevzamem* (take it, fenced).
   What it proves: the request is real work with a real way to get it wrong. *Pokaži mi · 90 s* plays a
   ten-caption tour on its own (Task 1, traps 3 and 4, Rentgen), with pause, skip and exit. State is shared
   by every visitor: a task someone already ran shows as done, and *Ponastavi in ponovi* runs it again.
   The tour never resets a task: a fenced job someone already finished is shown as it is.
2. **Na roke** (`/kanal/1?arm=hand`) → *Naredi na roke*. One page is copied 25 times with the breed name
   swapped, then run through the same audit the fenced job uses. Result: "25 kopij. Brez click ID-ja: 8. Stara
   cena: 6." and the list of failing pages with the check that failed. What it proves: copy-paste loses click
   IDs and freezes prices, and the audit catches both.
3. **Z ograjo** → *Prevzamem*. An 11-step job validates the breeds, generates and lints the copy, creates 25
   landers, funnels and slots, builds tracking and smoke-audits every page. Each step can be retried; a
   failed step shows its log and "Poskusi znova". It ends with a grid of 25 live links. What it proves: the
   same request done through one template and one URL builder passes the same audit.
4. **Spremeni ceno** (after the job). The pack-1 price changes once, in the price list. Fenced: "Ročno urejenih
   landerjev: 0. Posodobljenih: 25." and checkout charges the new price. By hand: the find-and-replace
   misses pages, and the audit counts the ones still showing the old price. What it proves: copy holds no
   price literal; prices resolve at render.
5. **Open any of the 25 links.** Each one is the ad's own destination URL played as an ad click: the
   platform's macros (campaign, ad set, ad id, ad name, placement) are filled with sample ids and a sample
   fbclid is added, as the platform would. Then the order button → checkout (on a second origin when
   `CHECKOUT_ORIGIN` is set) → *Jetzt bezahlen*. The confirmation says the order is attributed to the ad
   and why (the signed token in the checkout link). What it proves: the click survives the cross-origin hop
   to checkout, where no cookie of the lander's origin arrives.
6. **`/pasti`** → *Poženi vse*. Nine ways a click gets lost between ad and order (in-app browser jump to
   checkout, UTM without click ID, a shortener, a purchase three days later, a redirect that strips gclid,
   an unparseable ad name, a renamed live ad, an ad that never spends, a lander swapped mid-test). Each runs
   both arms against the real handlers with a modelled browser and shows its evidence: facts, timeline and
   the rows it wrote. What it proves: by hand fails the way the trap predicts, and the fence holds.
7. **Tvoj klik** (on `/`). Arrive through `/s/prijava` and a card shows your own click: the path, the
   referrer host, your browser family and whether a platform click ID was present. After a test order
   (step 5) it shows your latest click and how the order was attributed. It is the only real data in the
   demo.

8. **Task 2** (`/kanal/2`). Show a discount only to people who haven't bought. By hand: a list exported at
   T0, the coupon in every email, a checkout that takes any valid code; a customer who bought at T1 still
   gets it and redeems it. Fenced: the order transaction updates the customer, the outbox sends Klaviyo the
   status, the email block is conditional on it, and checkout checks the code server-side. The screen shows
   the same email for a prospect and a rebuyer side by side, every coupon attempt with both decisions, the
   prospect's order flipping their status and dropping them from the segment, and a report with what the
   blocked attempts would have cost. At checkout you can pick a demo buyer and the code yourself: each checkout visit gets its own copy of
   the buyers, so Lena (no orders yet) gets the code, Jonas (two orders) is refused, and *Poskusi znova kot
   isti kupec* shows Lena refused on her second order in the same visit. Paying twice with the same key
   returns the order already paid and says so.
9. **Task 3** (`/kanal/3`). Open Italy from one config file. By hand: the German landers with translated
   text, run through the same market audit: 26 of 26 pages fail, with eleven kinds of leak (internal links
   to /de/, German pixel, German prices, missing legal pages). Fenced: draft market, translation through a
   glossary with placeholder, residue and claims checks, funnels and Italian ad names, a six-part audit;
   the market goes live only on a pass. The commit that adds Italy touches nothing under `src/`.
10. **Rentgen** (`/rentgen`). The same Meta rows twice. The marketer view: rounded spend, link clicks,
    purchases, ROAS. The Rentgen view: the exact Insights request, spend as Meta's string and how much it
    was restated between pulls, clicks vs inline link clicks vs landing page views vs clicks we recorded,
    7d_click vs 1d_view, days still maturing, parsed name tokens, and the gap to the store split three ways
    (view-through, Meta evidence without a click ID, and a remainder named as unobservable). One CH
    campaign's reported value disagrees with the store's and is flagged. Rentgen opens on that account with
    the verdict on top; on a phone the tables become cards.
11. **Kako je nastalo** (`/how`). The brief, the decisions a reader notices first, every guarantee with its
    by-hand arm, the build log, and what the demo does not prove, each linked to its source in the repo.

## Real vs simulated

Real:
- The click path. `/go`, `/s`, landers and checkout are real route handlers. The click vault, signed click
  tokens, cookies, attribution and orders are real rows in Postgres.
- The audit and its checks. Every check has a mutant in `src/chaos/` that a test proves it kills.
- Task 1's job: the 25 landers, funnels and slots exist after it runs, and the price edit really inserts a
  price version.
- Your own click, if you came through the application link (origin `real`).

Simulated:
- The 21-day JF breed campaign in DE: ads, clicks, orders and spend come from a seeded PRNG with a virtual
  clock (origin `seed`), with four planted defects and ground truth stored beside them.
- Trap traffic: synthetic visitors on two synthetic origins (`shop.` and `checkout.pfotik.example`) with
  modelled browsers (Instagram in-app on iOS, desktop Chrome, Safari with ITP). These rows have origin
  `synthetic` and are labelled on screen.
- Lander copy and the Italian translation come from fixtures in this repo (`LLM_MODE=fixture`). With
  `LLM_MODE=live` and an admin cookie, Task 1 calls the live provider; anonymous visitors never can.
  Payment is a mock.
- Meta and Klaviyo are in-repo mocks that speak the vendors' wire formats: a Graph Insights mock with
  several pulls a day (so restatement is real), a CAPI sink that deduplicates on event_id, and a Klaviyo
  JSON:API mock with profiles, events and segments. The Task 2 story runs in virtual time per run.

Reports read only `seed` rows; every traffic row carries `seed`, `synthetic` or `real`.

## What this does not prove

- There is no real traffic beyond the visitor's own click.
- Browser behaviour (ITP, in-app browsers, cookie partitioning) is modelled from my reading of how they
  behave. It was not run on devices.
- Vendor adapters are verified only against in-repo mocks unless the matrix below says otherwise.
- CAPI deduplication is shown against the in-repo sink, not Meta. The browser half is a stub that posts
  the pixel's parameters; no real pixel loads.
- The Meta lens is derived from the seeded world with a stated model (PLAN D37), not from real accounts.
- Nothing here ran at production scale. The rate limiter is in-memory per instance, which is best effort on
  serverless.
- Attribution is last paid click within 7 days, by design. That is a rule, not a measurement of truth; the
  simulator's ground truth shows where it differs.

## Integration matrix

| Adapter | Mode in v3 | Verified against mock | Verified live |
|---|---|---|---|
| Lander copy provider | fixture; live for an admin (`LLM_MODE`) | yes, fixtures + copy lint | no |
| Translation provider (Task 3) | fixture | yes, glossary, residue and claims checks | no |
| Meta Insights (Graph mock + ingest) | mock (`META_INSIGHTS_MODE`) | yes, snapshots append-only by a DB trigger, canonical purchase type, account timezone | no |
| Meta Conversions API | mock sink (`TEST00000`), or `test` with `META_CAPI_TEST_EVENT_CODE` | yes, dedup with the pixel stub on event_id; the adapter refuses without a test code | `pnpm live:capi-test` is written (Test Events only) but not run: no keys and no route to Meta from the build VM |
| Klaviyo | mock (`KLAVIYO_MODE`) | yes, profiles, events, idempotent segment | `pnpm live:klaviyo-check` (read-only account GET) is written but not run, same reason; live mode throws |
| Event store | Postgres (`EVENT_STORE`) | n/a | |
| Payment | mock | yes, idempotent on a per-page key | |
| Outbox | Postgres | yes, a claim before each send, a 5-minute lease re-queues a row a crashed drain left in `sending` | |

## Decisions and tradeoffs

The full list, with reasons, is in `PLAN.md` (D1–D81). The ones a reader will notice first:
- Click-path handlers are plain `(Request, Deps) => Response` functions. Traps and tests drive the same
  functions in-process with per-host cookie jars, so no serverless function fetches itself.
- "A market is live only through a passing audit" is enforced by the schema (a composite foreign key plus
  a CHECK), not only by the service.
- Checkout takes no free text, so nothing a visitor types can be stored or shown to others.
- A customer whose only order was refunded still counts as a customer, so the new-customer code stays
  closed to them.
- The outbox claims a row before sending it, so a double submit at checkout sends one CAPI event.
- Landers are server-rendered HTML from one `renderLander()`. The audit reads exactly that output.
- Every lander carries an origin; a trap's throwaway landers are synthetic and never enter a launch scope.
- The demo state is shared by every visitor. A demo buyer is a copy per checkout visit; the tour never
  resets a task.

## Run locally

Needs Node 22+, pnpm, Postgres 16 and Chrome or Chromium (for `check:mobile`).

```bash
cp .env.example .env.local   # set DATABASE_URL and APP_SECRET at least
service postgresql start
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev
```

Tests use a separate database, `ovcar_test`. `pnpm gate` runs typecheck, lint, tests, a production build,
then smoke and `check:mobile` against `next start` on port 3100 with shop and checkout on two origins.
Mobile screenshots go to `docs/screens/mobile/`; `pnpm screens` captures every screen at 390 and 1440 to
`docs/screens/all/` (index in `docs/screens/all/README.md`).

The two live scripts, `pnpm live:capi-test` and `pnpm live:klaviyo-check`, need real keys (see
`.env.example`) and exit with code 2 and a message without them. They were written but never run: the
build VM has no keys and no route to Meta or Klaviyo.

## Deploy (Vercel + Postgres)

1. Create a Postgres database (Neon works; use its pooled URL).
2. Import the repo in Vercel and set the Production Branch to the branch holding this code
   (`claude/adoring-euler-4nmp66` until it is merged to the default branch). The build command comes from `vercel.json` (`pnpm vercel-build`), which runs
   migrations and the versioned, idempotent seed before `next build`.
3. Set the environment: `DATABASE_URL`, `APP_SECRET` (32+ random characters), `CRON_SECRET`, `ADMIN_TOKEN`,
   `SHOP_ORIGIN` (the production URL), and optionally `CHECKOUT_ORIGIN` (a second domain on the same
   project) and `REPO_URL`. Every variable is described in `.env.example`. Set `SHOP_ORIGIN` before the
   first build: the link-preview image URL is read at build time, so changing it later needs a redeploy.
   Leave the vendor modes at their defaults (mock); nothing else is needed for the demo.
4. The daily cron (`/api/cron/reset`, 03:17 UTC) restores the seed, deletes synthetic rows and purges real
   rows older than 30 days.
5. Check `/api/health`. It returns 200 with the seed version and the integration modes.
6. Put the functions in the database's region (Project Settings → Functions; here `fra1` for a Frankfurt
   Neon database) and allow 60 s. Each job step makes dozens of small queries; from `iad1` to Frankfurt a
   step ran past its 8 s budget and the Ovčar buttons failed. In the same region a step takes under 3 s.

Without `CHECKOUT_ORIGIN`, checkout shares the shop's origin and the cross-origin hop exists only in the
traps' synthetic profiles; the Pasti screen says so.

## Privacy

For a real visitor, Ovčar stores the path of the click, the referrer host and the browser family. It stores
no IP: rate limiting keys on a hash of IP and day held in memory. Real rows are deleted after 30 days. The
visits list (`/obiski`) needs `ADMIN_TOKEN`.
