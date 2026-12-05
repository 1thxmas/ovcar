# QA ship 3 (fresh eyes)

Brief: docs/briefs/sl3-qa.md. Local production build at http://localhost:3000, headless Chrome at 390×664
and 1440×900. Walked all eleven README steps, the tour, a checkout as Lena with WILLKOMMEN15 then
"Poskusi znova kot isti kupec", /how, and the link preview. Screenshots in docs/qa/ship-3/.

No blockers. No page errors, no 5xx, no horizontal overflow at 390 on /, /kanal/1-3, /pasti, /rentgen, /how.
The only 4xx seen is the intended 422 when Lena's second order is refused. Italy is live at the end
(audit run 5ed8889d, 26/26 × 12 checks green); it was already live when QA started, Prevzamem only
showed "Že izpeljano".

## Issues

| # | Severity | Step | Expected | Seen | Screenshot |
|---|---|---|---|---|---|
| 1 | major | 8, checkout retry | After "Poskusi znova kot isti kupec", the buyer list reflects that Lena has now bought | The select still reads "Lena: še ni kupila" directly above "Koda zavrnjena: koda je samo za nove stranke". The screen contradicts itself at the exact moment it is meant to prove something. | 08-second-lena-390.png |
| 2 | minor | 5/8, confirmation | Order summary and paid total agree | Summary box still shows "Gesamt 44,80 €" while the confirmation says "Gesamt: 38,81 €" with "povzetek zgoraj je pred popustom". The note explains it, but the reader has to reconcile the numbers. | 06-paid-lena-390.png |
| 3 | minor | 5, confirmation | "Poskusi znova kot isti kupec" and its sentence about order history appear only when a demo buyer was chosen | They also appear after an order with "brez kupca", where "kupec ohrani zgodovino naročil" means nothing | 16-paid-ad-1440.png |
| 4 | minor | 2 / tour step 2 | Counts add up or say they overlap | "Brez click ID-ja: 8. Stara cena: 6." next to "Strani, ki ne prestanejo revizije: 12". 8+6=14, so two pages fail both, but nothing says so. | 02-tour-390.png |
| 5 | minor | 9, Task 3 by hand | Audit findings in the UI language | Leak details are English ("3/3 internal links leave /it/", "price not in the EUR list", "no funnel slot points at this lander"), as are the fenced step logs ("26 IT landers with funnel, stream and slot v1"). Check ids (internal_links, ...) are fine as code, but the sentences are what a reader reads. | 11-task3-hand-1440.png, 12-task3-fenced-1440.png |
| 6 | minor | 3, grid of 25 links | Ad names don't wrap mid-token | "DE: SV - TSL - LDO - S0 / 01 - H01 ..." breaks "S001" across lines at 1440 | 03-tour-1440-4.png |
| 7 | minor | 1, `/` | Message 1 appears once | Tine's message 1 with Na roke / Prevzamem appears in the hero and again first in the "Kanal #dev-marketing" list right under it | 01-home-390.png, 17-home-1440.png |
| 8 | minor | footer, all pages | A production build shows a version (README: /api/health returns the seed version) | Footer says "različica dev" on the production build | 15-how-390.png |
| 9 | minor | `/` and `/rentgen` first paint | Content or skeleton | "Budim bazo …" alone on /rentgen at load (about 0.5 s), and in the Tvoj klik card on / | 10-rentgen-1440.png |
| 10 | minor | link preview | Each page has its own preview and og:url | og tags and /opengraph-image (1200×630 PNG, readable, on brand) are good, but /how shares the home page's og:title/description and there is no og:url | (og image checked by curl, 200 image/png) |
| 11 | minor | 10, Rentgen verdict | One short verdict | "Meta šteje 13 nakupov, trgovina 14. Trgovina jih našteje 1 več." says the same thing twice | 10-rentgen-1440.png |

## Claims on /how and in the README

Backed by what the app showed:
- Task 1 by hand: "25 kopij. Brez click ID-ja: 8. Stara cena: 6." Price edit: "Ročno urejenih landerjev: 0.
  Posodobljenih: 25", checkout 42,90 € → 39,90 €, by hand "popravljenih 20 strani, na 5 je še stara cena".
- Step 5: a grid link plays the ad click, the lander's checkout links go to the second origin (127.0.0.1:3000),
  and the order is "Pripis naročila: oglas · Razlog: podpisan žeton v povezavi" with the ad name. A /go URL
  without ad macros is attributed to "kanal", which is correct.
- Step 6: Poženi vse runs all nine in about 1 s; each shows both arms and Dokazi.
- Step 7: /s/prijava → card shows path "/s/prijava → /go/prijava", referrer, browser, "Click ID platforme: ni ga bilo".
- Step 8: Lena gets the code (5,99 € off), the retry refuses it; Task 2 shows both emails, the attempts table, Klaviyo outbox and "Unovčenja: 5 · Strošek popusta: 26,20 €".
- Step 9: by hand 26 of 26 fail with exactly eleven kinds of leak; fenced goes live only after the audit record.
- Tour: ten captions, about 7 s each (~70 s; the button says 90 s, /how says about 73 s, both consistent).
  It ran Task 1 fenced when it was not done and did not reset anything.

Not verifiable under this brief (no src/, no git): "the commit that adds Italy touches nothing under src/" (D60),
the test counts in the build log (77, 120), "every check has a mutant", and the GitHub links on /how
(github.com/1thxmas/petstile-demo, not fetched). No claim was contradicted by the app.

## Slovenian strings that read wrong

- Task 2 fenced: "Dva klica, en segment: prvi ga najde, drugi ga najde." Both calls "find" it; presumably
  "prvi ga ustvari, drugi ga najde".
- Checkout retry: "Lena: še ni kupila" after she has bought (issue 1).
- "Ročno urejenih landerjev: 0" reads as "manually edited: 0" in the fenced arm, which is right, but the README
  quotes it as "Urejenih landerjev: 0"; harmless, the README should quote the screen.
- Rentgen: "Trgovina jih našteje 1 več." duplicates the sentence before it.
