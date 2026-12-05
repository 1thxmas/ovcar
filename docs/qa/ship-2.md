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

## Round 2

Reader: QA, README.md and http://localhost:3000 only (production build). Headless Chrome via puppeteer-core at
390×664 (`-m`) and 1440×900 (`-d`). Date: 2026-12-05. Screenshots: `docs/qa/ship-2/r2-*.png`.

### Round-1 blockers and majors

| # | Round-1 issue | Status | What I saw | Screenshot |
|---|---|---|---|---|
| 1 | After *Poženi vse*, Italy fails its audit and stays draft | **Fixed** | *Poženi vse* on `/pasti` (all nine results back in ~1 s), then Task 3 *Ponastavi in ponovi* → *Prevzamem*: 14 steps in ~1.5 s, "audit run 5ed8889d passed: 26/26 landers × 12 checks green, IT is live", "Živi landerji: 26". Hand arm now says "26 od 26" with eleven kinds of leak, as the README says. Trap 9's landers no longer leak into Italy. | `r2-10-pasti-after-d.png`, `r2-11-kanal3-after-reset-d.png`, `r2-12-kanal3-after-prevzamem-d.png`, `r2-13-kanal3-hand-m.png` |
| 2 | Demo buyers used up by other visitors; Lena refused, Mia accepted | **Fixed** | Mia is gone; the buyers are Lena / Jonas / Paul and the form says "Vsak obisk blagajne dobi svojo kopijo kupcev". Lena + WILLKOMMEN15 is accepted on the first try (Popust 5,99 €, Gesamt 38,81 €). In one checkout, Jonas + code is refused ("koda je samo za nove stranke"), then switching to Lena in the same checkout is accepted. The confirmation now says "povzetek zgoraj je pred popustom" (helps round-1 #13). | `r2-06-lena-post1-m.png`, `r2-08-jonas-refused-m.png`, `r2-08-lena-after-jonas-m.png` |
| 3 | Tour takes ~28 s; steps differ from README | **Fixed** (slightly short) | 10 steps at ~7.2 s each: Zapri appears at 72.8 s on desktop and 73.2 s on phone, a little under the 75–90 s target and under the "90 s" label. README now describes the tour's real content (Task 1, traps 3 and 4, Rentgen). *Premor* now freezes both caption and counter (12 s paused: no change); on a phone, step 4 scrolls to the price result. Captions 3 and 4 still use the round-1 wording ("prek infrastrukture", "prevzame samo"). | `r2-00-tour-m-step04.png`, `r2-00-tour-m-paused.png`, `r2-00-tour-m-step09.png`, `r2-00-tour-m-step10.png` |
| 4 | Shared state: Task 1 and Italy already done, *Prevzamem* greyed out with no reason | **Partly fixed** | A done task now explains itself: "Že izpeljano: stanje demo je skupno vsem obiskovalcem. Da vidiš korake še enkrat, spodaj izberi Ponastavi in ponovi.", and the finished steps are listed. Still: a first visitor can only watch the job run by resetting it for everyone. Starting the tour resets Task 1 for everyone, and *Izhod* in the middle leaves it reset ("Najprej izpelji nalogo z ograjo."); a lander link someone else had open (`/go/de-sv-pudel`) then answers 404. Two tours running at once left Task 1 done but with the price unchanged (39,90 €), although one of them had just shown "Checkout zdaj zaračuna: 42,90 €". The state also loads in a moment after first paint (~0.2 s with *Prevzamem* enabled and no steps). | `r2-03-fence-done-d.png`, `r2-09-kanal3-start-m.png` |
| 5 | Rentgen opens on DE marketer view; point is two clicks away | **Fixed** | Rentgen opens on CH · CHF with a flagged box at the top: "Meta šteje 13 nakupov, trgovina 14. Trgovina jih našteje 1 več. Vrednost nakupov se ne ujema s trgovino: JF Rassen (CH)." and a *Pokaži, od kod razlika* button. Content is in ~0.6 s (a "Budim bazo …" line flashes first). Round-1 #7 is also fixed: the gap now reads "Trgovina našteje več kot Meta: 1". | `r2-14-rentgen-0s-d.png`, `r2-14-rentgen-3s-d.png`, `r2-14-rentgen-3s-m.png`, `r2-16-rentgen-gap-m.png` |
| 6 | Phone: key Rentgen numbers off screen, no scroll hint | **Partly fixed** | Each wide table now has "Tabela se pomika vstran →", and the "Ne ujema se" flag sits under the campaign name in the first column, so you can see it. The ratio that justifies the flag ("Meta / trgovina 118,0 %") is still off screen (table is 640 px wide in a 340 px box), and the raw-ad table (900 px) shows only name and spend. The marketer table on a phone shows Oglas + Poraba + part of Kliki. | `r2-16-rentgen-campaign-table-m.png`, `r2-14-rentgen-3s-m.png` |

### New issues

| # | Sev | Step | Expected | Seen | Screenshot |
|---|---|---|---|---|---|
| R2-1 | minor | 8 (checkout, second try) | A second try as Lena + WILLKOMMEN15 in the same checkout either shows that Lena is now a customer (code refused) or says this is the order already paid. | After paying as Lena, the form is gone and there is no way to try again. Reloading the same checkout URL and paying again as Lena + code silently returns the **same** order (Bestellnummer cc2fff90, "Popust: 5,99 € (koda velja)") with a second pixel hit deduplicated. Correct and idempotent, but nothing on screen says "already paid, same order". A reader trying to see Lena become a customer reads it as the fence accepting the code twice. | `r2-07-lena-second-try-m.png` |
| R2-2 | minor | 10 | *Pokaži, od kod razlika* takes you to the split of the gap. | On a phone, the button switches to the Rentgen view and scrolls only ~165 px: the screen shows the view toggle and the start of the *Zahteva* GET block. The split ("Meta proti trgovini") is about a screen and a half below, under the request. | `r2-15-rentgen-xray-first-m.png` |
| R2-3 | minor | 10 | Numbers on one row agree, or the row says why not. | The flagged campaign row shows Meta 708,07 CHF (13) vs store 697,13 CHF (14), then "Meta / trgovina 118,0 %". The heading explains that only comparable days count (12), but the row puts full-period totals next to a ratio of a different base, so 118 % looks wrong next to 708 vs 697. | `r2-16-rentgen-campaign-table-m.png` |
| R2-4 | minor | T | The tour lasts about what the button says, and the last step offers only what still makes sense. | 73 s against "90 s". Step 10 still shows *Premor / Preskoči / Izhod* for ~7 s before only *Zapri* is left (round-1 #8, last point). | `r2-00-tour-m-step10.png` |
| R2-5 | minor | 10 | One word for one thing. | Rentgen still mixes "Prenosi: 10" / "Vsak prenos" with "Izberi oglas za dneve, povlečenja in JSON" and the column "Popravek med povlečenji". | `r2-16-rentgen-campaign-table-m.png` |

Also re-checked and fine: Task 1 hand arm ("25 kopij. Brez click ID-ja: 8. Stara cena: 6.", 12 failing pages) and
fenced job (11 steps, 25 live links); lander → checkout on 127.0.0.1 → attribution "oglas · podpisan žeton v
povezavi"; *Tvoj klik* after an order ("Nakup pripisan oglasu"); no horizontal page overflow at either size; no
console errors besides the expected 422 on a refused code (and a 404 on a lander removed by a tour reset, R2-4/#4).
Round-1 minors I did not re-check unless noted above.

### State left behind

Task 1 is done (price unchanged at 39,90 €), Pasti has been run, test orders were placed as Lena and Jonas (refused)
in per-visit buyer copies. **Italy is live**: audit run 5ed8889d passed, 26 live landers, `/it/gelenk-fit-beagle` answers 200.
No run left Italy as a draft.
