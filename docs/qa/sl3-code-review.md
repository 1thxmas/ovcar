# SL3 code review (agent A, 2026-12-05)

Scope: click path, checkout, coupons, outbox, audit, jobs in `src/`. Read-only review against the CLAUDE.md invariants; nothing was fixed. Ten findings, most severe first. Each has the file:line, how it fails, and a severity.

## 1. HIGH: a lander accepts any signed click token in its URL and then records nothing
`src/http/lander.ts:18-22` (with `src/attribution/attribute.ts:31-34`)

When the URL has a valid `ovc`, the lander re-signs that token and skips `captureClick`. It never checks that the click belongs to this lander or market, or to this visitor, and it sets no visitor cookie.
Scenario: visitor A comes in through `/go/...` and lands on `/de/<slug>?...&ovc=<A's click>`. A copies the address bar into a WhatsApp group or an organic post. Visitor B opens it. B gets no click row and no `ovc_vid` cookie, and every checkout link carries A's token. B's order is credited as `click_token` / `ad` to A's ad, with `visitor_id` null. Organic sales inflate the ad's ROAS. A token from a `de` click pasted on a `ch` lander also works (see #2).

## 2. HIGH: checkout never checks the token's click against the order's market
`src/orders/place.ts:376`, `src/attribution/attribute.ts:31-34`

`attribute()` takes the token's click whenever it is in the 7-day window and paid. It never compares `clicks.market_code` with the market of the order (`input.m`).
Scenario: POST `/api/checkout` with `m=ch` and an `ovc` minted for a DE click, or a hand-edited checkout link that changes only `m`. The CH order (CHF, CH dataset/list) is attributed to a DE ad, so per-market attribution is corrupted. The `click_to_order` audit check (`checks.ts:156-168`) only catches this for the synthetic run, never for live traffic.

## 3. MEDIUM-HIGH: `/go` and `/api/checkout` serve markets that are not live
`src/http/routing.ts:59-80` (no `markets.status` filter), `src/http/go.ts:11-12`, `src/orders/place.ts:365-366`

Only `handleLander` checks `status === "live"` (`lander.ts:17`).
Scenario: in Task 3, `create_landers` writes funnels, streams and open slot versions for the draft market before any audit. A real hit on `/go/<draft-funnel>` records a real click for the draft market and then 302s to a lander that 404s. A POST `/api/checkout` with the draft market's `m` creates a paid `origin=real` order. `onOrderPaid` then enqueues CAPI and Klaviyo rows for the draft market's pixel, dataset and list. The checkout path breaks the invariant that a market is live only through a passing audit_run.

## 4. MEDIUM: the job runner has no step claim, so two calls run the same step and a done step can flip back to failed
`src/jobs/runner.ts:63-95`

`runNextStep` picks the first step that is not done with a plain read, and nothing claims it. Two POSTs to `/api/task{1,3}/{id}/step` (a double click, two tabs, or the tour plus a user) both run the same step at the same time. The "done" write is guarded (`:87`), but the failure write at `:91` is not.
Scenario: call A finishes and marks the step `done`. Call B hits a unique-violation or the 8 s timer and overwrites it to `failed`. If that was the last step, the job is already `status=done` (`:88`) while a step reads `failed`, and the next call re-runs it (for example `go_live` records a second audit_run). The timeout (`:80-83`) does not cancel `step.run`, so a timed-out step keeps writing in the background while the retry runs alongside it.

## 5. MEDIUM: an old checkout token beats a newer paid click (not "last paid click")
`src/attribution/attribute.ts:33-34`

The token wins whenever it is inside the window, even if the visitor's cookie has a newer paid click.
Scenario: Monday the visitor clicks ad A and leaves the lander tab open. Wednesday they click ad B (a new click and the same cookie). Thursday they buy from the old tab. The order is credited to A as `click_token`, although `latestPaidClick` would return B. This contradicts the documented model (memory/project_attribution_model.md: last paid click, 7 days). Fix: compare `ts` and take the newer one.

## 6. MEDIUM-LOW: the audit's attribute parser can be fooled, and it fails open for single-quoted hrefs
`src/audit/checks.ts:12-15`, `:36-42`

`new RegExp('\\bhref="...')` also matches inside `data-href="..."`, because `-`/`h` is a word boundary, and the first match wins.
Scenario 1: `<a data-href="<correct checkoutUrl()>" href="https://pay.example/x" data-checkout>` passes `checkout_links`, but the browser follows the hand-made `href`.
Scenario 2: in `internal_links`, `<a href='/at/foo'>` (single quotes or no quotes) gives `attr()` null, so the href becomes "" and is dropped. A link that leaves the market path goes unchecked. Each check has a chaos mutant, but none uses these HTML shapes.

## 7. LOW-MEDIUM: `go_live` trusts audit results from earlier steps
`src/jobs/task3.ts:271-279`

`go_live` reads the `audit_N` outputs from `prior` and records them as the live audit_run without re-checking anything.
Scenario: a lander's copy or a price changes between `audit_2` and the `go_live` click. This is the window where a step failed and a human fixed or edited something, or where #4 re-runs a step. The market goes live on a pass for HTML that no longer exists.

## 8. LOW-MEDIUM: a failing re-audit never takes a live market down
`src/audit/golive.ts:202-208`

On `passed=false` the run is recorded, but `markets.status` and `live_audit_run_id` keep pointing at the old pass.
Scenario: Task 3 is re-run (or the market is re-audited) after a lander was broken by hand. The audit fails, the UI shows "stays live", and traffic keeps flowing to a market whose latest audit failed. This may be intended, but no code or doc says so.

## 9. LOW: the idempotency key replays an order whatever the payload
`src/orders/place.ts:363-364`

The first statement returns any existing order with the same `key`, before market, product, pack, buyer or coupon are compared.
Scenario: a client that reuses a key (a stale form, or a retry after the visitor changed the pack or coupon) gets `200` with `replayed: true` for an order with a different product, total and coupon. The UI shows it as the new purchase. Anyone holding a key can also read that order's totals and attribution. The replay should be refused when the payload differs.

## 10. LOW: order VAT leaves out shipping
`src/orders/place.ts:407-419`

`vatMinor` is computed from `subtotal - discount` only, but `totalMinor` adds `market.shippingMinor`.
Scenario: assuming shipping is a gross amount like the prices, every order with shipping understates `vat_minor`, and any net-revenue report or CAPI value built from `total - vat` is overstated by the shipping VAT. EU VAT on shipping follows the goods.

---
Checked and found sound: the coupon decision runs under a customer row lock in the order transaction (no double redemption), refunds keep the new-customer coupon closed, the outbox claim and lease guards (`drain.ts:138-157`), `mergeRawQuery` key comparison, and the token HMAC (timing-safe, uuid-shaped value).
