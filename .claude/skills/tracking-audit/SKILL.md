---
name: tracking-audit
description: Run the market audit against server-rendered lander HTML and list every failing check with its reason.
---

# tracking-audit

Runs the full per-lander market audit (src/audit) on every lander of a market:
collectAuditInput() snapshots the rendered HTML, prices, funnel slot, the /go redirect, legal pages,
a synthetic click-to-order run (origin synthetic) and the ad names; runChecks() applies 12 checks:
internal_links, checkout_links, prices, lang_hreflang, pixel_ids, unresolved_tokens, source_residue,
funnel_slot, tracking_redirect, legal_pages, click_to_order, ad_names.

## Run
```
pnpm tsx scripts/tracking-audit.ts        # every market
pnpm tsx scripts/tracking-audit.ts <CODE> # one market, code from config/markets
```
Prints "passed/total" per market and one `FAIL slug check: reason` line per failing check.
Exit code 1 if any lander fails.

## Proof
On a fresh seed every market prints N/N and exits 0. That the checks can go red is proven by
src/audit/audit.test.ts: each check has a mutant in src/chaos/mutants.ts that it kills, only that
check flips, and every check id has a mutant.
