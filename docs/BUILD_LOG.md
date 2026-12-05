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

## P2 (main thread): design foundation
- Skill invoked; dealt once (hero triptych re-dealt to centred, nav-mega re-dealt to nav-centre, lit ground sand). docs/DESIGN.md holds the deal and conflicts.
- Kit CSS/JS copied unchanged to public/assets (ui/ui.js added after a 404). Fonts self-hosted from Google Fonts (latin + latin-ext) in public/fonts, per the brief's offline rule.
- Kit JS loads after hydration (dynamic import in a client component) so it never edits DOM React is hydrating.
- `/`: centred hero whose window is the #dev-marketing channel; channel + "Tvoj klik" split; Pasti teaser on the inverse ground with the line-carries-colour moment and a still of trap 3 in both arms; footer-statement with close-word, repo link, commit, modes.
- 390×664 first screen measured: headline, sub-line, button, framing line, message 1 and both its buttons end at y=620.
- Gate runs against `next start` on :3000 (`gate.mjs http://localhost:3000/`):
  - Round 1: FAIL 18. Real fixes: lead contrast, footer row on the grid, channel marked as a UI fragment (`.ui`), splits for #kanal and #pasti, trap-3 picture added, the inverse ground leaking into the card's tokens.
  - Round 2: FAIL 6. Fixes: hero window `data-visual` (cards.md), lead contrast selector, close-word line height, "Tvoj klik" card in #kanal, #pasti two phone screens.
  - Round 3: GATE: OPEN 7 (rounds used up, non-blocking). Open: close__word "Ovčar" caron reported cut; hero window's second message ends 7px under the 1440 content line; #pasti/footer gap at 390; "Tvoj klik" card text inset 17px from the wrap line (edge-left ×3); #kanal sparse at 1440 (47%). Carried to the ship-line pass.
  - Waivers (2 of 5): container-edges on the moment's own injected stage; hero-lines on the brief's verbatim h1.

## SL1 skill runs (2026-12-04)

Each project skill run once against the seeded dev database.

### adname-lint (one good name, the seeded en-dash name, one without the market prefix)
```
ok    DE: JF - TSL - LAB - S014 - H03 - AB - V2
FAIL  DE: JF – TSL - BEA - S001 - H01 - OV - V1
      reason: separator is U+2013 (typographic dash), not "-"
      fix:    DE: JF - TSL - BEA - S001 - H01 - OV - V1
FAIL  DE JF TSL LAB
      reason: must start with "{MKT}: "
      fix:    no automatic fix; rebuild the name with buildAdName()

1/3 names pass
exit 1
```

### tracking-audit (all live markets). The DE failures are the simulator's two planted defects (D16): the en-dash ad name on beagle and the boxer slot swapped to the generic lander on day 12. The audit finds both.
```
AT (live): 1/1 landers pass all 12 checks  [111 ms]
CH (live): 1/1 landers pass all 12 checks  [35 ms]
DE (live): 24/26 landers pass all 12 checks  [804 ms]
  FAIL gelenk-fit-beagle  ad_names: "DE: JF – TSL - BEA - S101 - H01 - LS - V1": separator is U+2013 (typographic dash), not "-" (fix: DE: JF - TSL - BEA - S101 - H01 - LS - V1)
  FAIL gelenk-fit-boxer  funnel_slot: funnel de-jf-boxer: slot closed
  FAIL gelenk-fit-boxer  tracking_redirect: /go redirects to http://localhost:3000/de/gelenk-fit, not /de/gelenk-fit-boxer
  FAIL gelenk-fit-boxer  click_to_order: click recorded for another lander
exit 1
```

### breed-landers --reset (Task 1, SV x 25 in DE), first 8 and last 6 lines
```
reset: Task 1 jobs, SV landers and funnels, price edits removed
job 7a2f4dcc-65bf-4f46-a70e-c60d010c7da2
ok   validate_breeds     19 ms  25 breeds valid for DE (de-DE)
ok   generate_copy       28 ms  25 breeds via fixture (landers-tsl.v1): 0 generated, 25 from cache
ok   lint_copy           49 ms  175 blocks clean: no claim words, no price literals, only known tokens
ok   create_landers     319 ms  25 landers with funnel and slot v1 (25 new, 0 already there)
ok   build_tracking      11 ms  25 destinations from adDestination(), 25 ad names parse (e.g. DE: SV - TSL - LAB - S001 - H01 - OV - V1)
ok   smoke_audit_1      239 ms  senior-vital-labrador: pass (12/12) | senior-vital-golden-retriever: pass (12/12) | senior-vital-schaeferhund: pass (12/12) | senior-vital-franzoesische-bulldogge: pass (12/12) | senior-vital-dackel: pass (12/12)
...
      DE: SV - TSL - VIZ - S001 - H01 - OV - V1
      http://localhost:3000/go/de-sv-vizsla?sub1={{campaign.id}}&sub2={{adset.id}}&sub3={{ad.id}}&sub4={{ad.name}}&sub5={{placement}}
live  http://localhost:3000/de/senior-vital-havaneser
      DE: SV - TSL - HAV - S001 - H01 - OV - V1
      http://localhost:3000/go/de-sv-havaneser?sub1={{campaign.id}}&sub2={{adset.id}}&sub3={{ad.id}}&sub4={{ad.name}}&sub5={{placement}}
exit 0
```

## SL1 pnpm gate

```
▶ typecheck
✔ typecheck (3s)
▶ lint
✔ lint (5s)
▶ test
      Tests  77 passed (77)
✔ test (55s)
▶ build
✔ build (5s)
▶ smoke
smoke: all passed
✔ smoke (1s)
▶ check:mobile
check:mobile: all passed, screenshots in docs/screens/mobile
✔ check:mobile (20s)
gate: PASS
```

## SL1 design gate (ship line, `/` at `next start` :3000)
- Armed: `gate.mjs --start http://localhost:3000/ --kind software --category "internal tracking tool for marketing requests" --primary "Na roke: 25 landerjev"`.
- Round 1: FAIL 7, the seven carried from P2. Real fixes: page CSS lost to the kit on equal specificity (the kit's links load after Next's CSS), so `.closing__cta .close__word` gets its line height and the "Tvoj klik" card moves onto the wrap line (a rule above, no inset box); #pasti uses the kit's `g2m` two-screen split on phones instead of a bare `--hm: 2` that left a 359px hole; #kanal's channel at lead size fills its screen; hero messages 8px tighter.
- Round 2: FAIL 1, hero-screen: message 2 in the hero window ran 8px past the 1440 fold. The brief puts only message 1 on the first screen and the full channel is the next section, so the hero window holds message 1 alone.
- Round 3: GATE: PASS. Waivers unchanged (2 of 5). 15 WARN, non-blocking.
- Looked at: `/` at 1440 (full page and #pasti scrolled into view, where the line-carries-colour moment draws the trap-3 picture) and at 390 (#pasti across its two screens). `pnpm check:mobile` re-run after the hero change: all passed.

## SL1 QA and final gate
- Fresh-eyes QA (docs/briefs/sl1-qa.md), round 1: 1 blocker (README order path never showed attribution), 2 major (evidence drawer unreadable, rate limit read as failure), 20 minor, 12 strings. Report docs/qa/ship-1.md.
- Round 2: blocker and majors fixed; 1 new major (sample ad ids lost precision past MAX_SAFE_INTEGER), fixed after the round and verified by script. docs/qa/ship-1-round2.md, with the outcome and what stays open.

```
▶ typecheck
✔ typecheck (2s)
▶ lint
✔ lint (4s)
▶ test
      Tests  77 passed (77)
✔ test (53s)
▶ build
✔ build (5s)
▶ smoke
smoke: all passed
✔ smoke (1s)
▶ check:mobile
check:mobile: all passed, screenshots in docs/screens/mobile
✔ check:mobile (19s)
gate: PASS
```

## SL2 contracts (main thread)
- Migration 0001: coupons, carts, coupon_attempts, outbox, mock_vendor, insights_snapshots. `onOrderPaid(tx, ctx)` inside the order transaction with one enqueuer per destination; `drainOutbox` with one sender per destination; `Fetcher` so mocks answer in process (PLAN D33).
- Failed: the architecture test (no market code literal in src/) tripped on a column named `at`, Austria's code. Renamed to `attempted_at`, migration regenerated, stale tables dropped from the dev and test databases (D34).

## SL2 split
- Three subagents in worktrees on the frozen contracts, each with its own database pair: D (Task 2 stack), E (Task 3 stack), F (Meta lens, Graph mock, ingest, Rentgen data, CAPI sink). Briefs: docs/briefs/sl2-d-task2.md, sl2-e-task3.md, sl2-f-meta-rentgen.md.
- Main thread meanwhile: /prva-dva-tedna, channel messages 2 and 3, the tour driver and its steps, the live Anthropic copy provider behind LLM_MODE=live plus the admin cookie.
- Incident: a usage limit stopped the session mid-phase; the container restart lost the worktrees and their unpushed branches. All three agents were relaunched from their briefs with "commit early and often". Nothing from the first attempts survived, so nothing from them was merged.
- Merges: F first, then D, then E. Conflicts only in src/http/rate-limit.ts (each agent added its route group), combined by hand. After the merges one test failed as expected: place.test.ts listed the Klaviyo outbox rows only, and F's enqueuer now adds the CAPI purchase row; the expectation was updated.
- Each agent's decisions were numbered D35+; renumbered in PLAN.md (F D35–D46, D D47–D59, E D60–D68).
- Verified after merge: E's config-only commit 9df20e7 touches config/ and fixtures/ only (`git show --stat`, no src/ path).

## SL2 screens (main thread)
- /rentgen (marketer view against Rentgen, toggle as client state), /kanal/2, /kanal/3, checkout with demo buyer and coupon selects, CAPI drain and pixel stub after payment, Rentgen in the nav.
- Caught by screenshot: the kit's unlayered 12-column `.grid` overrides Tailwind's `grid` utility, so the two-arm layout and the 25-link grid had been stacking (Task 1 included since SL1). Tool screens now use `[display:grid]` (D71). The kit's `dl` styles broke the fact lists the same way (`dl.facts`).
- Caught by the new smoke check: a double submit ran two concurrent outbox drains and both sent the same CAPI Purchase (sink: server 2). Fixed with a claim step in drainOutbox (b0abaea), regression test fails on the old code. memory/feedback_outbox_claim.md.
- Tour: 10 steps, headless run at 390×664 against `next start`, done in 28.1 s (limit 100 s). Frames in docs/screens/tour/.

## SL2 skill run: new-market (IT), run by subagent E
```
market IT (it-IT, EUR) from DE, scope JF × TSL
reset: IT market, landers, funnels, prices, audit runs and Task 3 jobs removed
job f38b031b-9ae2-481e-bf78-5043f0829926
ok   draft_market       16 ms  IT (it-IT, EUR) is draft: pixel 910000000000004, dataset 920000000000004, list KL-IT-01, 2 price(s) added | launch scope JF × TSL, translated from DE (de-DE)
ok   translate          81 ms  26 DE landers, 177 blocks via fixture (translate-copy.v1): 26 translated, 0 from cache | checked: placeholders kept, 7 glossary terms, no de-DE residue, claims and price literals linted in it-IT
ok   create_landers    167 ms  26 IT landers with funnel, stream and slot v1 (26 new, 0 already there)
ok   build_tracking     11 ms  26 destinations from adDestination(), 26 IT ad names parse (e.g. IT: JF - TSL - ALL - S001 - H01 - OV - V1)
ok   audit_1           233 ms  gelenk-fit: pass (12/12) | gelenk-fit-australian-shepherd: pass (12/12) | gelenk-fit-beagle: pass (12/12) | gelenk-fit-berner-sennenhund: pass (12/12) | gelenk-fit-border-collie: pass (12/12)
ok   audit_2           176 ms  gelenk-fit-boxer: pass (12/12) | gelenk-fit-chihuahua: pass (12/12) | gelenk-fit-cocker-spaniel: pass (12/12) | gelenk-fit-dackel: pass (12/12) | gelenk-fit-dalmatiner: pass (12/12)
ok   audit_3           157 ms  gelenk-fit-franzoesische-bulldogge: pass (12/12) | gelenk-fit-golden-retriever: pass (12/12) | gelenk-fit-havaneser: pass (12/12) | gelenk-fit-husky: pass (12/12) | gelenk-fit-jack-russell: pass (12/12)
ok   audit_4           126 ms  gelenk-fit-labradoodle: pass (12/12) | gelenk-fit-labrador: pass (12/12) | gelenk-fit-malteser: pass (12/12) | gelenk-fit-mops: pass (12/12) | gelenk-fit-pudel: pass (12/12)
ok   audit_5           112 ms  gelenk-fit-rottweiler: pass (12/12) | gelenk-fit-schaeferhund: pass (12/12) | gelenk-fit-shih-tzu: pass (12/12) | gelenk-fit-vizsla: pass (12/12) | gelenk-fit-weimaraner: pass (12/12)
ok   audit_6            29 ms  gelenk-fit-yorkshire-terrier: pass (12/12)
ok   go_live            16 ms  audit run 85e435dd passed: 26/26 landers × 12 checks green, IT is live

job done in 1125 ms. 26 live links, e.g.:
... (26 live links listed)
by hand (DE pages, translated text only, computed, never persisted): 26/26 pages red
  internal_links    26 pages  gelenk-fit: 3/3 internal links leave /it/: /de/legal/impressum
  checkout_links    26 pages  gelenk-fit: 2/2 links market de: http://localhost:3000/checkout?m=de&p=JF&pk=1&ovc=00000000-0000-4000-8000-00000000a302.6GOdOSgv4r3R7d6lEnDUB3
  prices            26 pages  gelenk-fit: price not in the EUR list: 34,90 €, 89,90 €
  lang_hreflang     26 pages  gelenk-fit: html lang is de-DE, market locale it-IT
  pixel_ids         26 pages  gelenk-fit: pixel 910000000000001 (DE), dataset 920000000000001 (DE)
  source_residue     2 pages  gelenk-fit-franzoesische-bulldogge: source-locale residue: ö
  funnel_slot       26 pages  gelenk-fit: no funnel slot points at this lander
  tracking_redirect 26 pages  gelenk-fit: /go redirects to http://localhost:3000/de/gelenk-fit, not /it/gelenk-fit
  legal_pages       26 pages  gelenk-fit: legal page missing: impressum, datenschutz, agb
  click_to_order    26 pages  gelenk-fit: order market DE; CAPI dataset 920000000000001; Klaviyo list KL-DE-01; click recorded for another lander
  ad_names          26 pages  gelenk-fit: "DE: JF - TSL - ALL - S001 - H01 - OV - V1" names DE/JF/TSL/ALL, lander is IT/JF/TSL/ALL
```

## SL2 design gate (`/` at `next start` :3000)
- The container restart removed `.taste-skill/build.json`; a new round was opened with the SL1 arguments (`--primary "Pokaži mi · 90 s"`). Waivers unchanged (2 of 5).
- Round 1: FAIL 1, neighbour at 390: with buttons on all three channel messages, #kanal ended 108px into a screen and showed the #pasti heading.
- Round 2: FAIL 1, screen-height: #kanal with the kit's `g2m` split (head on one phone screen, channel on the next) measured 2.04 screens.
- Round 3: GATE: PASS after phone-only message padding (#kanal 1688px = 2 × 844 at 390). 14 WARN, non-blocking.
