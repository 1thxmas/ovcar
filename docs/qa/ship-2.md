# QA ship 2: fresh-eyes walkthrough

Reader: QA, using README.md and http://localhost:3000 only (production build, QA_URL not set).
Browser: headless Chrome via puppeteer-core, 1440×900 (desktop, `-d`) and 390×664 (phone, `-m`).
Date: 2026-12-05. Screenshots: `docs/qa/ship-2/`.

## Five-second impression

A calm, well-made page with a big Slovenian headline ("Tri prošnje iz marketinga. Dva načina, kako jih
izpeljati."), a "demo · izmišljeni podatki" pill, and a chat message from Tine with *Na roke* / *Prevzamem*.
I get that it is an internal tool demo about doing marketing requests "by hand" vs "fenced". I do not yet
get *what* breaks (attribution) until I read the subline. The blue *Pokaži mi · 90 s* button is the obvious
first click; it appears three times on the home page. No layout breakage at either size, no horizontal
overflow anywhere I looked.

## Rentgen ten-second impression

On arrival (`/rentgen`, DE selected, "Pogled marketinga" selected) Rentgen shows a long, plain table of 50
DE ad names with rounded spend, link clicks, purchases and ROAS. In ten seconds it reads as "an ads report",
not as an x-ray: nothing is flagged, nothing is compared, and the one interesting thing the README promises
(a CH campaign whose value disagrees with the store) is two clicks away (CH · CHF, then the *Rentgen*
toggle). A curious reader may spot the en-dash in "DE: JF – TSL - BEA" but nothing tells them it matters.
Once switched to the Rentgen view it is genuinely good: the exact Insights request, Meta 166 vs store 144
with the gap split 8 / 12 / 2, per-ad restatement, clicks/inline/LPV/ours, parsed tokens, the unparseable
name and the renamed ad called out. On a phone the important columns (and the "Ne ujema se" flag) sit off
screen to the right inside horizontally scrolling tables.

## Issues

Most severe first. Step numbers are the README walkthrough steps (T = tour).

| # | Sev | Step | Expected | Seen | Screenshot |
|---|---|---|---|---|---|
| 1 | blocker | 6 → 9 | Running the traps and opening Italy are independent; the fenced Italy job passes the audit and goes live. | After *Poženi vse* on `/pasti`, Task 3 shows "Landerji: 28" and *Prevzamem* fails at the last step: "audit run 708511c2 failed, IT stays draft: t9-c183c28ecd-a funnel_slot…; t9-c183c28ecd-b …". The two landers trap 9 (*Zamenjan lander v testu*) creates leak into the Italy scope. *Poskusi znova* fails the same way (audit run 634fff86). The hand arm also says "28 od 28" instead of README's 26 of 26. The demo is now left with IT as *osnutek* for every visitor, and nothing in the UI can repair it. | `09-kanal3-after-rerun-d.png`, `09-kanal3-retry-fail-d.png`, `09-kanal3-m.png` |
| 2 | major | 8 (checkout) | Demo buyer labels match what the fence decides: "Lena: še ni kupila" gets the code, "Mia: kupila po izvozu seznama" is refused. | First try: Lena + WILLKOMMEN15 refused ("koda je samo za nove stranke"); Mia + WILLKOMMEN15 **accepted** (Popust 6,44 €, total 41,36 €). Mia is refused only after her own order. The demo buyers are global and get used up by earlier visitors, while their labels stay fixed, so a reader sees the fence apparently fail on exactly the case it exists for. | `08-lena-post-m.png`, `08-mia-post-m.png` |
| 3 | major | T | *Pokaži mi · 90 s* plays the walkthrough's ten steps in about 90 s. | The tour runs about 28 s (≈2.7 s per caption), too fast to read a caption and look at the page. Its ten steps are not the README's ten: it covers Task 1, traps 3 and 4 and Rentgen; no checkout, no *Tvoj klik*, no Task 2 or 3. | `00-tour-m-step01.png` … `00-tour-m-step10.png` |
| 4 | major | 2, 3, 9 | A first visitor runs each arm and watches it work. | State is shared: on first arrival Task 1's fenced job is already done and Italy is already "v živo", so *Prevzamem* is greyed out with no explanation. The only way to see the job run is to find *Ponastavi in ponovi* at the bottom, which also resets it for everyone else. The tour resets Task 1 too (the price section then says "Najprej izpelji nalogo z ograjo."). | `02-hand-before-d.png`, `09-kanal3-before-d.png`, `00-tour-d-00.png` |
| 5 | major | 10 | Rentgen makes the point within seconds. | It opens on DE in the marketer view, which looks like any ads report. The flagged CH campaign needs two clicks (CH · CHF, then *Rentgen*). | `10-rentgen-10s-d.png`, `10-rentgen-xray-ch-campaigns-d.png` |
| 6 | major | 10 (phone) | On a phone, the key numbers are visible. | Tables scroll horizontally inside the page. Marketer view shows only Oglas + Poraba; the campaign table hides "Meta / trgovina" and the "Ne ujema se" flag; the raw-ad table shows only name + spend. Nothing hints that it scrolls. | `10-rentgen-m.png`, `10-rentgen-xray-gap-m.png`, `10-rentgen-xray-table-m.png` |
| 7 | minor | 10 | The unobservable remainder is a non-negative share of the gap. | CH: Meta 13, store 14, gap −1, "Trgovina tega ne vidi: −1". A negative "the store can't see this" reads like a bug; it needs a line for "the store has more than Meta". | `10-rentgen-xray-gap-m.png` |
| 8 | minor | T | Pause freezes the tour. | After *Premor* on step 3, the counter moved to "Korak 4 od 10" while the caption stayed on step 3's text. On a phone, step 4 ("Cena se spremeni enkrat…") shows the lander grid, not the price result (no scroll to the element). The final step keeps *Premor / Preskoči* for a moment, then only *Zapri*. | `00-tour-m-step04.png` |
| 9 | minor | 2 | Hand-arm failures listed like the README says ("the list of failing pages with the check that failed"). | The list says 12 pages but shows 5 in the card (the rest is in a clipped inner area). Check names are raw identifiers (`checkout_links`, `prices`). "Stara cena: 6" appears before any price change, so "old price" is unexplained at that point. Hand result vanishes after *Ponastavi in ponovi*. | `02-hand-result-d.png` |
| 10 | minor | 4 | Same numbers across the screen. | The hand arm says "Stara cena: 6" in step 2 and "5 jih ima še staro ceno" in step 4. Maybe both right, but unexplained to a reader. | `04-price-d.png`, `02-hand-result-d.png` |
| 11 | minor | 3, 9 | README: "smoke-audits every page" / "a six-part audit". | Each audit step shows one lander ("senior-vital-dackel: pass (12/12)"), so it reads like 5 (or 6) pages were checked, not 25. Task 3's "six parts" are batches, not six kinds of check. Job step logs are English. | `03-fence-done-d.png`, `09-kanal3-after-d.png` |
| 12 | minor | 8 | The by-hand numbers add up. | "Izvoz CSV …, vrstic: 2", then "Mailov s kodo: 4", then "Unovčenja: 5". The reader cannot tell where 4 and 5 come from. "Prvi klic: že obstaja. Drugi klic: že obstaja." undercuts the idempotency point (the first call should create). Date format "11-30 01:00" is not Slovenian. | `08-kanal2-after-d.png` |
| 13 | minor | 8 (checkout) | Checkout shows the discount before paying. | Choosing a code changes nothing until payment. The confirmation then says "Gesamt: 41,36 €" while the summary box above still says 47,80 €. A wrong code gives a 422 and a red line; that is fine. | `08-mia-pre-m.png`, `08-mia-post-m.png` |
| 14 | minor | 1 | First screen is the team's channel (README). | First screen is a hero; the channel follows below. Message 1 is shown twice (hero preview and the channel). *Pokaži mi · 90 s* appears 3 times on desktop. | `01-home-d.png`, `01-home-m-full.png` |
| 15 | minor | 3 | Section belongs to the task. | Under the Senior-Vital task, "Katera pasma prodaja" reports the Gelenk-Fit campaign, which reads like the wrong product. Ad names in the 25-link grid wrap mid-token ("S0 / 01"). | `02-hand-result-d.png` |
| 16 | minor | 6 | Evidence readable in the UI language. | *Dokazi* facts and timeline are English dev identifiers (`clickIdKeptIn`, "tap the ad in Instagram's in-app browser"). The header line mentions `CHECKOUT_ORIGIN`, an env-var name. Traps 3 and 4 already show results before the first run on a fresh browser (shared state). | `06-pasti-dokazi-d.png`, `06-pasti-before-d.png` |
| 17 | minor | 10 | Clicking an ad opens its detail in view. | `?ad=…#oglas` reloads at the top of the page, and a red dashed outline appears around the request block. The detail ("Dnevi oglasa") is far below. | `10-rentgen-ad-detail-d.png` |
| 18 | minor | 7 | Path is readable. | "Pot" lists every hop including repeats: "/s/prijava → /go/prijava → /go/de-sv-dackel → /go/de-sv-dackel → …". Otherwise *Tvoj klik* works: before an order it shows path, referrer, chrome, "ni ga bilo"; after an order "Testno naročilo · Nakup pripisan oglasu". | `07-tvoj-klik-m.png`, `07-tvoj-klik-after-order-m.png` |

What worked as described: step 5 (lander from /go with macros and fbclid, price 42,90 € after the price
change, order button to checkout on 127.0.0.1, *Jetzt bezahlen*, "Pripis naročila: oglas · Razlog: podpisan
žeton v povezavi"); step 6 (all nine traps run, both arms, the hand arm fails, the fence holds); Task 2's
side-by-side email (code block hidden for Jonas) and the attempts table; the mobile menu. No page had
horizontal overflow; no console errors besides the expected 422s on refused codes.

## Speed (production build, local)

Page loads 1.0–2.2 s to `load`. Hand arm (Task 1) result in ~0.5 s. Fenced Task 1 job: 11 steps in ~3 s.
Price change ~0.5 s. Italy fenced job ~2 s. *Poženi vse* on Pasti: no visible "done" state, so I could not
time it; all nine had results within my 60 s wait. Payment ~1–2.5 s.

## Slovenian strings that read wrong

| Where | Seen | Better |
|---|---|---|
| Home, under the CTA | Demo ob prijavi: interno orodje za izmišljeno znamko. | Demo za prijavo: interno orodje za izmišljeno znamko. |
| Tour step 3 | Zdaj isto prek infrastrukture: ena predloga, 25 pasem iz podatkov. | Zdaj isto z ograjo: ena predloga, 25 pasem iz podatkov. |
| Tour step 4 | Vseh 25 strani jo prevzame samo. | Vseh 25 strani jo prevzame samodejno. |
| Task 1, price | Na roke je urejenih 20 strani, 5 jih ima še staro ceno. | Na roke: popravljenih 20 strani, na 5 je še stara cena. |
| Task 1, price | Urejenih landerjev: 0. Posodobljenih: 25. | Ročno urejenih landerjev: 0. Posodobljenih: 25. |
| Rentgen | Povlečenja: 10 / Vsako povlečenje se doda kot nova vrstica | Prenosi: 10 / Vsak prenos se doda kot nova vrstica |
| Rentgen | Sled Mete brez click ID-ja | Meta ima sled, click ID-ja ni |
| Rentgen | Trgovina tega ne vidi | Trgovina tega ne more videti |
| Task 3 | Trg je živ samo, če ga revizija spusti. | Trg gre v živo samo, če ga revizija spusti skozi. |
| Pasti | Pasti vedno tečejo na dveh sintetičnih izvorih (shop. in checkout.pfotik.example), tudi ko ta namestitev nima ločenega CHECKOUT_ORIGIN. | Pasti vedno tečejo na dveh izmišljenih domenah (shop. in checkout.pfotik.example), tudi če ta namestitev nima ločene domene za blagajno. |
| Task 2 | Status prej: rebuyer / first_time / prospect | Status prej: stalna stranka / prvi nakup / še ni kupila |
| Checkout | Ovčar · demo kupec in koda | Ovčar · izberi demo kupca in kodo |

The rest (Kanal, Pasti, *Na roke*, *Z ograjo*, *Prevzamem*, "Tvoj klik še ni zapisan…", "Koda zavrnjena:
koda je samo za nove stranke", "brez kupca se ne da preveriti, ali je stranka nova") reads naturally and
uses "ti" consistently. Lander copy is German (de-DE) and Italian, as intended. In the Italian breed grid,
"Siberian Husky" is English (Italian: "Husky siberiano").

## State left behind

My runs changed shared state: Task 1 was reset and re-run (price is now 42,90 €), Task 2 was re-run, Pasti was
run (traps 1–9 have results), and test orders were placed as Mia and with no buyer. **Italy (Task 3) is now
draft and its fenced job fails** (issue 1); *Ponastavi in ponovi* and *Poskusi znova* did not restore it.
