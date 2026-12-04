# QA ship 1: fresh-eyes walkthrough

Reviewer: fresh-eyes QA, using only README.md and http://localhost:3000 (local production build).
Browser: headless Chrome. 390×664 (isMobile, touch) first, then 1440×900. Date: 2026-12-04.
Screenshots: `docs/qa/ship-1/` (`m*` = 390×664, `d*` = 1440×900). Paths below are relative to `docs/qa/`.

## Five-second read of the first screen

"Three requests from marketing. Two ways to do them. By hand, tracking quietly breaks; here a test
catches every such mistake." Below it is a chat message from a "Meta media buyer" asking for 25 landers,
with two buttons. My read after five seconds: a demo of an internal marketing-ops tool that turns
marketing requests into checked jobs, aimed at people who know what a "lander" and "click ID" are. I did
not learn the product's name for it (the fence, "ograja") or the brand (Pfotik) from the first screen.
The clearest one-line description ("Interno orodje, ki prošnje marketinga ogradi, da ne pokvarijo
pripisovanja.") is only in the footer. The main call to action (hero and header) is "Na roke: 25
landerjev", the arm that is meant to fail, which I found odd as a first click (the README says this is a
deliberate choice). "Demo ob prijavi" reads as "demo at login"; I only understood it means "demo for a job
application" after reading the README.

Screens: `ship-1/m01-home-first-screen.png`, `ship-1/d01-home-first-screen.png`.

## Issues, by severity

Counts: 1 blocker, 2 major, 20 minor.

### Blocker

**B1. The README's order path ends in "no attribution", so the attribution claim is not shown (steps 5 and 7).**
- Did: (a) Task 1 grid → Rottweiler → "Senior-Vital für meinen Rottweiler bestellen" → checkout on
  `127.0.0.1:3000` (so a second origin is set) → "Jetzt bezahlen". (b) Fresh browser: `/s/prijava` → `/`
  (card shows my click) → Task 1 grid → Beagle → order → pay → "Poglej svoj klik". Repeated at 1440×900 with
  Husky.
- Expected: README step 5: "The confirmation says how the order was attributed (ad, channel or none) and
  why... What it proves: the click survives the cross-origin hop to checkout." Step 7: "after a test order,
  that it was attributed to you".
- Seen: every time, "Pripis naročila: brez pripisa / Razlog: ni sledi klika", even though the checkout URL
  carried an `ovc=` token. Back on `/`, the "Tvoj klik" card is unchanged and says nothing about the order.
  The card also says "Click ID platforme: ga ni bilo" and then "Click ID je shranjen na strežniku, ne v
  piškotku brskalnika.", which contradict each other. A probe outside the README path (`/go/de-jf?fbclid=qa123`
  → Gelenk-Fit lander → pack → pay) did attribute the order, as "kanal" with "podpisan žeton v povezavi", not
  "oglas". So the mechanism works, but a reader who follows the README never sees it.
- Screens: `ship-1/m05d-confirmation.png`, `ship-1/m07b-order-confirmation-after-prijava.png`,
  `ship-1/m07c-tvoj-klik-after-order.png`, `ship-1/d05b-confirmation.png`, probe `ship-1/m05h-probe-go-link-confirmation.png`.

### Major

**M1. On the trap evidence drawer, the "Dejstva" (facts) table cannot be read at either width (step 6).**
- Did: `/pasti` → "Poženi vse" → "Dokazi" on trap 1.
- Expected: facts that can be read, then the timeline and the rows it wrote (README step 6).
- Seen: the facts keys are on top of each other in one line ("clickIdOnOrderattributionclickId..."),
  and the values wrap one or two characters per line in tall columns. Same at 1440×900. The timeline and
  "Zapisane vrstice" below it can be read. The close button's × is drawn outside its box (half off-screen
  at 390; the box looks empty at 1440), though "Zapri" works and Escape closes it.
- Screens: `ship-1/m06d-dokazi-drawer.png`, `ship-1/m06e-dokazi-drawer-scrolled.png`, `ship-1/m06f-dokazi-drawer-scrolled2.png`, `ship-1/d06a-dokazi-drawer.png`.

**M2. "Poženi vse" hits a rate limit after a few runs, and the screen says it's an ordinary failure (step 6).**
- Did: pressed "Poženi vse" four times over about ten minutes (once per pass, as a reader showing it to
  someone might).
- Expected: either it runs, or it says to wait.
- Seen: on the third run, trap 9 got HTTP 429. On the fourth, traps 6–9 got 429. Each one shows "Ta korak ni
  uspel. Nič ni izgubljeno, lahko ga ponoviš." with "Poskusi znova", which fails again right away. Nothing
  says "too many runs, wait a minute". It recovered after about a minute. Trap results also don't survive a
  reload (every trap is back to "Še ni pognano."), so a reader who reloads has to run them again and uses
  up more of the limit.
- Screen: `ship-1/d06c-pasti-rate-limited-bottom.png`.

### Minor

| # | Step | Expected | Seen | Screenshot |
|---|---|---|---|---|
| m1 | 5 | "Zurück zum Shop" on the confirmation goes somewhere in the shop | It goes to `localhost:3000/de`, which is a Slovenian Ovčar 404 ("Te strani ni.") | `ship-1/m05g-zurueck-zum-shop-404.png` |
| m2 | 5 | Reloading the confirmation keeps it | Reload shows the unpaid checkout again with "Jetzt bezahlen", so it is easy to place a second order | `ship-1/m05b-checkout.png` (state after reload) |
| m3 | 5 | Lander price claim matches the offer | "Ab 42,90 € pro Dose" while the 3-pack is 99,90 € (33,30 €/Dose). "Ab" (from) is wrong. Same on the Gelenk-Fit lander ("Ab 34,90 €") | `ship-1/m05a-lander-full.png` |
| m4 | 5, 7 | The confirmation's "Poglej svoj klik" lands on the card | It goes to `/#kanal`. On mobile the card is about one screen down from that anchor, below the channel intro | `ship-1/m05f-poglej-svoj-klik.png` |
| m5 | 7 | The card appears only after `/s/prijava` (README) | It also appears after just opening a lander from the Task 1 grid, with "Preusmeritve: /de/senior-vital-dackel → /". The "→ /" at the end is my return to home, not a redirect, so the label "Preusmeritve" (redirects) is wrong for this list | `ship-1/m05f-poglej-svoj-klik.png` |
| m6 | 7 | After `/s/prijava`, the reader sees their click | The card is below the hero, about 1.5 screens down at 390 px. The first screen looks the same as without the link. The `?ovc=…` token stays in the address bar | `ship-1/m07-prijava-landing.png`, `ship-1/m07a-tvoj-klik-card.png` |
| m7 | 6 / 1 | Home teaser for trap 3 matches the trap | Home shows trap 3 ending in "Nakup brez oglasa" / "Nakup pripisan oglasu". `/pasti` trap 3 ends in "Parametri izgubljeni" / "Parametri ohranjeni" | `ship-1/m01c-home-pasti-section-2.png`, `ship-1/m06b-pasti-after-run.png` |
| m8 | 6 | Red means by hand failed, green means fenced held | Trap 9's by-hand badge is a red "Zgodovina zlita", and trap 7's fenced badge is a green "Zgodovina zlita". The same words mean failure in one trap and success in the other, with no explanation | `ship-1/m06c-pasti-after-full.png` |
| m9 | 6 | Slovenian UI | Evidence timeline and facts are English ("tap the ad in Instagram's in-app browser", "order 3980 EUR minor, attribution none via none"). Raw profile ids are shown ("Profil: ig-inapp-ios") | `ship-1/m06e-dokazi-drawer-scrolled.png`, `ship-1/m06-pasti-top.png` |
| m10 | 2 | Failing pages say what failed, in words | Raw check ids "checkout_links" and "prices" as red tags. The failing pages can't be opened | `ship-1/m02b-na-roke-result.png` |
| m11 | 3 | Slovenian UI | All job step logs are English ("25 breeds valid for DE (de-DE)", "25/25 landers live and audited") | `ship-1/m03a-fence-progress-0.png` |
| m12 | 3 | "smoke-audits every page" (README) is visible | The five "Smoke revizija landerjev n/5" steps each name one page (dackel, rottweiler, yorkshire-terrier, malteser, havaneser). The last line says "25/25 landers live and audited", but the screen shows 5 audited pages | `ship-1/m03c-fence-done-full.png` |
| m13 | 3 | The reader sees the job end | At 390 the 11 steps and the 25-link grid appear below the button. Nothing scrolls or says "done". The job took about 1–1.5 s, so it's over before a reader looks. The grid has odd grey bands between cells | `ship-1/m03b-fence-done.png`, `ship-1/m03d-fence-grid.png` |
| m14 | 2 | By-hand result is still there after reload, like the fenced job | After a reload the by-hand result is gone and the fenced grid is still there | `ship-1/m03-fence-screen.png` |
| m15 | 1–4 | Task 1 is about Senior-Vital | "Katera pasma prodaja" under Task 1 is the Gelenk-Fit campaign, with no link to the task. At 390 its table is 545 px wide inside a scroll box, and the Prihodek column is cut off with no hint that it scrolls | `ship-1/m02c-na-roke-result-full.png` |
| m16 | 1–4 (desktop) | At 1440 the two arms sit side by side | "Na roke", "Z ograjo" and "Sprememba cene" are stacked full-width. Step check icons are on their own line above each label | `ship-1/d03-fence-running-view.png` |
| m17 | 6 (desktop) | Trap number next to its title | At 1440 the number "1" is on its own line, far above the title | `ship-1/d06-pasti-after-run.png` |
| m18 | 1 (desktop) | Clean section edge | A thin light rounded strip shows across the top of the dark "Devet pasti" section | `ship-1/d01b-home-pasti.png` |
| m19 | all | Shared state | "Ponastavi in ponovi" has no confirmation and is global. After it, every lander link 404s (`/de/senior-vital-rottweiler` → 404) for anyone else partway through the walkthrough | `ship-1/m08-reset-done.png` |
| m20 | all | Production polish | `/favicon.ico` is 404 on every page (a console error). Footer and `/api/health` say "različica dev" / commit "dev" on a production build | `ship-1/m01d-home-full.png` |

### Slovenian strings that read wrong

| String | Where | Problem | Suggestion |
|---|---|---|---|
| "Demo ob prijavi: interno orodje za izmišljeno znamko." | `/` hero | "ob prijavi" reads as "at login/sign-up". The job-application meaning isn't clear | "Demo za prijavo na delovno mesto: …" |
| "Tri prošnje. Vsaka ima dva izida: na roke in z ograjo." | `/`, `/kanal` | "Na roke" and "z ograjo" are ways of doing it, not outcomes ("izida") | "Vsako lahko izpelješ na dva načina: na roke ali z ograjo." |
| "Tvoj klik še ni zapisan. Pride s povezavo iz prijave." | `/` card | "Pride s povezavo" is awkward | "Zapiše se, ko prideš prek povezave iz prijave." |
| "Shranjeno: pot, gostitelj napotitelja in družina brskalnika." | `/` card | Literal calques of "referrer host" and "browser family" | "pot, domena, s katere si prišel, in vrsta brskalnika" |
| "Click ID platforme: ga ni bilo" | `/` card | Unnatural word order for a value | "ni ga bilo" or simply "ne" |
| "Preusmeritve" | `/` card | The list includes ordinary page views, not only redirects | "Pot" |
| "Strani z rdečo revizijo: 12" | Task 1, by hand | "rdeča revizija" is a calque | "Strani, ki ne prestanejo revizije: 12" |
| "Na roke: urejenih strani: 20. Še s staro ceno: 5." | Task 1, price | Two colons in one clause | "Na roke je urejenih 20 strani, 5 jih ima še staro ceno." |
| "Naložen, a ne porablja" | trap 8 | "Naložen" (uploaded/loaded) for an ad | "Objavljen, a ne porablja" |
| "Brez zastavice" / "Zastavica dvignjena" | trap 6, 8 | Calque of "flag raised" | "Brez opozorila" / "Opozorilo sproženo" |
| "Ta korak ni uspel. Nič ni izgubljeno, lahko ga ponoviš." | `/pasti` error | A trap is not a "korak", and it doesn't say why it failed (here a rate limit) | "Past se ni izvedla (preveč zagonov). Počakaj minuto in poskusi znova." |
| "Smoke revizija landerjev 1/5" | Task 1 job | English/Slovenian mix | "Hitra revizija landerjev 1/5" |

The rest reads naturally and keeps the informal "ti" form consistently ("Najprej izpelji nalogo z ograjo.",
"Vsako past poženeš v obeh izvedbah.", "Poglej svoj klik"). Lander and checkout German is natural (I did
not see ß/ss issues: the market is de-DE).

## What worked

- Server responded throughout. Pages loaded in about 50–200 ms. No horizontal page overflow at 390 except the
  table and drawer noted above.
- Home at 390 and 1440: clear hero, a working mobile menu, and the #pasti teaser draws correctly when you
  scroll to it.
- Step 2: "Naredi na roke" gave exactly the README result: "25 kopij. Brez click ID-ja: 8. Stara cena: 6."
  plus 12 failing pages with the check that failed (`ship-1/m02b-na-roke-result.png`).
- Step 3: the fenced job ran 11 steps in order, step by step, all green, ending in a grid of 25 working links
  (`ship-1/m03c-fence-done-full.png`). "Prevzamem" is disabled afterwards, and the grid survives a reload.
- Step 4: "Spremeni ceno" showed "Urejenih landerjev: 0. Posodobljenih: 25." and "Checkout zdaj zaračuna:
  42,90 € (39,90 € → 42,90 €)", plus the by-hand count. The lander and checkout then showed 42,90 €
  (`ship-1/m04a-price-after.png`, `ship-1/m05-lander-top.png`).
- Step 5: the lander is clean and readable on a phone. Checkout is on a second origin, totals add up
  (42,90 + 4,90 = 47,80; 99,90 + 4,90 = 104,80), and payment completed in about 40 ms with an order number.
  The "Plačilo je navidezno" / "Testzahlung" banners are honest.
- Step 6: "Poženi vse" ran all nine traps in about 1.5 s. Every pair came out as predicted (by hand red,
  fenced green), and each card is labelled "sintetični promet, prave vrstice".
- Step 7: `/s/prijava` → `/go/prijava` → `/` recorded the hops and the card appeared, as described.
- "Ponastavi in ponovi" cleared the job, the grid and the price change. "Spremeni ceno" is disabled again.
  Task 1 was left reset at the end of this review.
