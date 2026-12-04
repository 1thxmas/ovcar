# Ovčar

An internal tool for a fictional dog-supplement brand, Pfotik. Marketing asks for things faster than the
tracking can absorb them: 25 landers by tomorrow, a discount for new customers only, a new country by Friday.
Done by hand, each request quietly breaks attribution (a click ID lost on a redirect, a price pasted into 25
pages, a live ad renamed). Ovčar puts a fence around those requests: the invariants live in code, schema and
tests, not in rules people have to remember.

Every guarantee comes with a "by hand" arm (*Na roke*) that really runs and really fails, next to the fenced
arm (*Z ograjo*), and both are judged by the same audit. The UI is in Slovenian; code and docs are in English;
lander copy is in the market language (de-DE, de-AT, de-CH with ss, never ß).

This is version 1 (ship line 1): the click path, nine traps and Task 1. Task 2 (new-customer discount),
Task 3 (open Italy), the Rentgen screen, the tour and `/how` come in later versions.

## Two-minute walkthrough

1. **`/`**. The first screen is the team's channel: a media buyer asks for 25 landers, one per breed.
   Message 1 has two buttons, *Na roke* (by hand) and *Prevzamem* (take it, fenced). What it proves: the
   request is real work with a real way to get it wrong.
2. **Na roke** (`/kanal/1?arm=hand`) → *Naredi na roke*. One page is copied 25 times with the breed name
   swapped, then run through the same audit the fenced job uses. Result: "25 kopij. Brez click ID-ja: 8. Stara
   cena: 6." and the list of failing pages with the check that failed. What it proves: copy-paste loses click
   IDs and freezes prices, and the audit catches both.
3. **Z ograjo** → *Prevzamem*. An 11-step job validates the breeds, generates and lints the copy, creates 25
   landers, funnels and slots, builds tracking and smoke-audits every page. Each step can be retried; a
   failed step shows its log and "Poskusi znova". It ends with a grid of 25 live links. What it proves: the
   same request done through one template and one URL builder passes the same audit.
4. **Spremeni ceno** (after the job). The pack-1 price changes once, in the price list. Fenced: "Urejenih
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
- Lander copy comes from fixtures in this repo (`LLM_MODE=fixture`). Payment is a mock.
- Meta and Klaviyo are mocks. In v1 the only vendor-shaped code is the minimal Insights ingest, which reads
  fixtures.

Reports read only `seed` rows; every traffic row carries `seed`, `synthetic` or `real`.

## What this does not prove

- There is no real traffic beyond the visitor's own click.
- Browser behaviour (ITP, in-app browsers, cookie partitioning) is modelled from my reading of how they
  behave. It was not run on devices.
- Vendor adapters are verified only against in-repo mocks unless the matrix below says otherwise.
- CAPI deduplication is not in v1. When it comes, it will be shown against a mock sink, not Meta.
- Nothing here ran at production scale. The rate limiter is in-memory per instance, which is best effort on
  serverless.
- Attribution is last paid click within 7 days, by design. That is a rule, not a measurement of truth; the
  simulator's ground truth shows where it differs.

## Integration matrix

| Adapter | Mode in v1 | Verified against mock | Verified live |
|---|---|---|---|
| Lander copy provider | fixture (`LLM_MODE`) | yes, fixtures + copy lint | |
| Meta Insights ingest | fixture | yes, `src/ingest/insights.test.ts` | |
| Meta Conversions API | not built (ship line 2) | | |
| Klaviyo | not built (ship line 2) | | |
| Event store | Postgres (`EVENT_STORE`) | n/a | |
| Payment | mock | yes, idempotent on a per-page key | |

## Decisions and tradeoffs

The full list, with reasons, is in `PLAN.md` (D1–D28). The ones a reader will notice first:
- Click-path handlers are plain `(Request, Deps) => Response` functions. Traps and tests drive the same
  functions in-process with per-host cookie jars, so no serverless function fetches itself.
- "A market is live only through a passing audit" is enforced by the schema (a composite foreign key plus
  a CHECK), not only by the service.
- Checkout takes no free text, so nothing a visitor types can be stored or shown to others.
- The tour slipped to the next version. The primary button on `/` is Task 1 *Na roke*.
- Landers are server-rendered HTML from one `renderLander()`. The audit reads exactly that output.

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
Mobile screenshots go to `docs/screens/mobile/`.

## Deploy (Vercel + Postgres)

1. Create a Postgres database (Neon works; use its pooled URL).
2. Import the repo in Vercel. The build command comes from `vercel.json` (`pnpm vercel-build`), which runs
   migrations and the versioned, idempotent seed before `next build`.
3. Set the environment: `DATABASE_URL`, `APP_SECRET` (32+ random characters), `CRON_SECRET`, `ADMIN_TOKEN`,
   `SHOP_ORIGIN` (the production URL), and optionally `CHECKOUT_ORIGIN` (a second domain on the same
   project) and `REPO_URL`. Every variable is described in `.env.example`.
4. The daily cron (`/api/cron/reset`, 03:17 UTC) restores the seed, deletes synthetic rows and purges real
   rows older than 30 days.
5. Check `/api/health`. It returns 200 with the seed version and the integration modes.

Without `CHECKOUT_ORIGIN`, checkout shares the shop's origin and the cross-origin hop exists only in the
traps' synthetic profiles; the Pasti screen says so.

## Privacy

For a real visitor, Ovčar stores the path of the click, the referrer host and the browser family. It stores
no IP: rate limiting keys on a hash of IP and day held in memory. Real rows are deleted after 30 days. The
visits list (`/obiski`) needs `ADMIN_TOKEN`.
