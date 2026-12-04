# QA ship 1, round 2: re-walk against the rebuilt app

Reviewer: fresh-eyes QA, README.md (re-read; steps 5 and 7 changed) and http://localhost:3000 only.
Build: `/api/health` reports seed `sl1-2`. Headless Chrome at 390×664 (isMobile, touch), then 1440×900.
Date: 2026-12-04. New screenshots: `docs/qa/ship-1/r2-*.png` (20). Paths below are relative to `docs/qa/`.
Round 1 report: `ship-1.md`.

## Counts

0 blocker, 1 major (new), 9 minor (2 new, 7 carried over from round 1). Of the round-1 items I was asked to
verify, B1, M1, M2, m1, m2, m3, m4, m5 and m17 are fixed. 10 of the 12 Slovenian strings are fixed.

## Verification of round-1 items

| Item | Result | What I saw | Screenshot |
|---|---|---|---|
| B1: attribution on the README path | **Fixed** | `/s/prijava` → Task 1 *Prevzamem* → Rottweiler grid link (now `/go/de-sv-rottweiler?sub1…&fbclid=IwAR0demo9` → 302 → lander) → *bestellen* → checkout on `127.0.0.1:3000` → *Jetzt bezahlen*: "Pripis naročila: oglas / Razlog: podpisan žeton v povezavi · Klik: 7ab73845". Same with Beagle at 390 after the price change, and with Husky at 1440. "Tvoj klik" on `/` then shows "Pot /s/prijava → /go/prijava → /go/de-sv-beagle", "Click ID platforme: fbclid", "Testno naročilo: Nakup pripisan oglasu". The contradiction "ga ni bilo" / "shranjen na strežniku" is gone ("Ovčarjev click ID je shranjen…") | `ship-1/r2-06-confirmation.png`, `ship-1/r2-08-tvoj-klik-after-order.png` |
| M1: evidence drawer | **Fixed** | "Dejstva" is a key/value list that can be read at 390 and 1440. The close button is a visible "Zapri" text button inside the header. It closes on tap; Escape also works | `ship-1/r2-12-drawer-mobile.png`, `ship-1/r2-13-drawer-mobile-scrolled.png`, `ship-1/r2-18-desktop-drawer.png` |
| M2: results survive reload | **Fixed** | After *Poženi vse* and a reload, all nine traps still show their results (0 "Še ni pognano"). Also true after a rate-limited run: reload shows the last good results | `ship-1/r2-11-pasti-after-reload.png` |
| M2: rate-limit message | **Fixed** | Pressing *Poženi vse* 12 times at 250 ms intervals gave 11 OK and 88 HTTP 429 responses. Each limited trap shows "Preveč zagonov naenkrat. Počakaj minuto in poskusi znova." with *Poskusi znova* | `ship-1/r2-16-pasti-rate-limited.png` |
| M2: repeated *Poženi vse* | **Fixed** | Six presses in a row, each after the previous run finished (about 2.5 s apart): all 54 trap runs returned 200, no failures. The button shows "Teče …" and is disabled while running | `ship-1/r2-14-pasti-after-repeated-runs.png`, `ship-1/r2-15-pasti-repeated-bottom.png` |
| m1: "Zurück zum Shop" 404 | **Fixed (removed)** | The confirmation no longer has the link. `/de` is still 404, but nothing links to it now | `ship-1/r2-06-confirmation.png` |
| m2: reload then pay again | **Fixed** | Reloading the confirmation still shows the unpaid checkout with *Jetzt bezahlen* (44,80 €). Paying again returns the same order "Bestellnummer: 287df0db" with the same attribution. No second order | `ship-1/r2-07-confirmation-reload.png` |
| m3: lander price wording | **Fixed** | "Eine Dose kostet 39,90 €." (42,90 € after the price change). No "Ab" | `ship-1/r2-05-lander.png` |
| m4: "Poglej svoj klik" target | **Fixed, with a new minor** | It links to `localhost:3000/#tvoj-klik` and lands on the card, but the card's heading is hidden under the sticky header (see n2) | `ship-1/r2-08-tvoj-klik-after-order.png` |
| m5: "Preusmeritve" label and the stray "→ /" | **Fixed** | The label is now "Pot", and the path ends at the last click hop (`/go/de-sv-beagle`), not at my return to `/` | `ship-1/r2-08-tvoj-klik-after-order.png` |
| m17: trap number on its own line at 1440 | **Fixed** | "1. Skok na checkout v in-app brskalniku" is on one line | `ship-1/r2-17-desktop-pasti.png` |

### Slovenian strings (round-1 list)

| Round-1 string | Now | Status |
|---|---|---|
| "Demo ob prijavi: interno orodje za izmišljeno znamko." | unchanged | **not fixed** (`ship-1/r2-01-home.png`) |
| "Tri prošnje. Vsaka ima dva izida: …" | "Tri prošnje. Vsako lahko izpelješ na dva načina: na roke ali z ograjo." | fixed |
| "Tvoj klik še ni zapisan. Pride s povezavo iz prijave." | "… Zapiše se, ko prideš prek povezave iz prijave." | fixed |
| "gostitelj napotitelja in družina brskalnika" | "pot, domena, s katere si prišel, in vrsta brskalnika" | fixed |
| "Click ID platforme: ga ni bilo" | "ni ga bilo" | fixed |
| "Preusmeritve" | "Pot" | fixed |
| "Strani z rdečo revizijo: 12" | "Strani, ki ne prestanejo revizije: 12" | fixed |
| "Na roke: urejenih strani: 20. Še s staro ceno: 5." | "Na roke je urejenih 20 strani, 5 jih ima še staro ceno." | fixed |
| "Naložen, a ne porablja" | unchanged | **not fixed** (`ship-1/r2-15-pasti-repeated-bottom.png`) |
| "Brez zastavice" / "Zastavica dvignjena" | "Brez opozorila" / "Opozorilo sproženo" | fixed |
| "Ta korak ni uspel. …" (rate limit) | "Preveč zagonov naenkrat. Počakaj minuto in poskusi znova." | fixed |
| "Smoke revizija landerjev 1/5" | "Hitra revizija landerjev 1/5" | fixed |

## Issues, by severity

### Major

**N1 (new). The 25 "ad clicks" share three ad ids, so "attributed to the ad" cannot point at the right ad for most breeds (steps 3, 5).**
- Did: read the 25 grid links on Task 1 after *Prevzamem* (each is now `/go/de-sv-<breed>?sub1…sub5&fbclid=…`).
- Expected: README step 5: each link is "the ad's own destination URL played as an ad click" with the ad id
  macro filled. Each breed has its own ad name (sub4, e.g. "DE: SV - TSL - BEA - …"), so I expected 25
  distinct ad ids.
- Seen: `sub3` (ad id) is `120200000000001000` for 9 breeds (Labrador to Boxer), `120200000000001010` for 15
  (Rottweiler to Magyar Vizsla), and `120200000000001020` only for Havaneser. Ad set (`sub2`) and campaign
  (`sub1`) look fine, and each fbclid is unique. The values look like 18-digit ids that lost their last digits.
  The confirmation and card say only "oglas" without naming the ad, so the reader can't see which ad got the
  order. Going by the ids in the links, a Beagle order and a Labrador order would be credited to the same ad.
- Screenshot: `ship-1/r2-09-fence-grid.png` (grid with ad names; the ids are in the link URLs).

### Minor

| # | Step | Expected | Seen | Screenshot |
|---|---|---|---|---|
| n2 (new) | 5, 7 | "Poglej svoj klik" shows the card with its heading | At 390 the `#tvoj-klik` anchor puts the "Tvoj klik" heading at y≈17 px, under the 55 px sticky header. The card starts at "Pot…" and the heading is hidden | `ship-1/r2-08-tvoj-klik-after-order.png` |
| n3 (new) | 6 | Rapid presses can't lock other readers out | *Poženi vse* re-enables about 0.5 s after each run, so repeated taps start full runs. Twelve quick taps produced 88 HTTP 429s and showed "Preveč zagonov…" on every trap, replacing the results on screen until reload. The README says the limiter is per instance, so anyone sharing the instance could be locked out for a minute | `ship-1/r2-16-pasti-rate-limited.png` |
| c1 (carried, m6) | 7 | The card is visible after arriving via `/s/prijava` | Still about 1.5 screens down at 390 (heading at y≈949). The `?ovc=…` token stays in the address bar | `ship-1/r2-02-prijava-first-screen.png` |
| c2 (carried, m9) | 6 | Slovenian UI | Drawer fact keys are camelCase English (`clickIdKeptIn`, `attributionLevel`), and the timeline is English | `ship-1/r2-12-drawer-mobile.png` |
| c3 (carried, m11/m12) | 3 | Slovenian logs; "every page" smoke-audited is visible | Job logs are still English. The 5 "Hitra revizija" steps still name one page each, while the last line says "25/25 landers live and audited" | `ship-1/r2-04-fence-after.png` |
| c4 (carried, m16) | 1–4 desktop | Arms side by side at 1440 | Still stacked full-width | `ship-1/r2-19-desktop-kanal1.png` |
| c5 (carried, m19) | all | Shared state is safe | *Ponastavi in ponovi* still has no confirmation. After it, every grid link 404s for anyone partway through (`/go/de-sv-beagle` → 404) | `ship-1/r2-20-reset-done.png` |
| c6 (carried, m20) | all | Polish | `/favicon.ico` still 404 on every page. Footer still says "različica dev" | `ship-1/r2-01-home.png` |
| c7 (carried, strings) | 1, 6 | Natural Slovenian | "Demo ob prijavi" and "Naložen, a ne porablja" are unchanged (see the strings table) | `ship-1/r2-01-home.png` |

Not re-checked this round (not in scope): m7, m8, m10, m13, m14, m15, m18.

## Test-tool note

On my first mobile pass, my script waited for the text "25 živih", which also appears in the step label
"Mreža 25 živih povezav". It clicked *Spremeni ceno* while the button was still disabled, so the first order
(Rottweiler, 39,90 €) was placed before the price change. I redid the step: the price change showed "Urejenih
landerjev: 0. Posodobljenih: 25." / "42,90 € (39,90 € → 42,90 €)" / "Na roke je urejenih 20 strani, 5 jih ima
še staro ceno.", and the next order charged 42,90 € (47,80 € total) (`ship-1/r2-10-price-after.png`). This
was my mistake, not a product issue.

## What worked

- The whole README path ran end to end at 390 and 1440 with no errors except the favicon 404.
- Step 2: "25 kopij. Brez click ID-ja: 8. Stara cena: 6." and 12 failing pages, as documented (`ship-1/r2-03-hand-result.png`).
- Step 3: the 11 steps ran in order and ended in the 25-link grid, now with each ad name and a sentence
  explaining that each link is a modelled ad click.
- Step 4: the price change behaves as documented, and the lander and checkout follow it.
- Step 5: attribution "oglas" via "podpisan žeton v povezavi" across the second origin, on both viewports.
  Paying again returns the same order.
- Step 6: the drawer can be read. Results persist. The rate-limit message is clear and recovers after a minute.
- Step 7: the card shows the path, referrer, browser, fbclid and "Testno naročilo: Nakup pripisan oglasu".
- Task 1 was reset at the end with *Ponastavi in ponovi* (`ship-1/r2-20-reset-done.png`). *Prevzamem* is enabled and *Spremeni ceno* is disabled.

## Outcome (main thread, after round 2)

Two rounds used, per the brief. Fixed after round 2, verified by walking the B1 path again with a script:
- N1 (major): the sample ad ids were built by adding to an 18-digit JS number past Number.MAX_SAFE_INTEGER,
  so they collapsed onto three values. They are now built as strings: 25 distinct ad ids. The confirmation
  also names the credited ad ("Oglas: DE: SV - TSL - LAB - S001 - H01 - OV - V1"), read from the stored click.
- n2: #tvoj-klik has a scroll margin under the sticky nav.
- n3: a rate-limited run keeps the previous result on screen next to the wait message. The bucket is per
  client (hash of IP and day), so one reader's rapid taps do not lock out other readers on a deployment;
  locally every request is the same client.

Left open, by decision:
- "Demo ob prijavi" and "Naložen, a ne porablja" are the brief's verbatim strings.
- Drawer facts keys, timeline and job logs stay English: they are code-level evidence (field names, HTTP
  lines). Slovenian labels for them are a ship line 2 item.
- The two Task 1 arms stack at 1440; the card under the fold after /s/prijava; reset without confirmation
  (shared demo state, reset daily by design); favicon.ico 404; "različica dev" locally (the deploy sets the
  commit from VERCEL_GIT_COMMIT_SHA).
