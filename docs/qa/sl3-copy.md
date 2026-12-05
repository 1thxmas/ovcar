# SL3 copy review: src/messages/sl.ts

Read-only review as a native Slovenian editor (brief docs/briefs/sl3.md, "copy:" line). Nothing in sl.ts was edited.
Criteria: informal singular (ti), no first-person past or conditional, "oznaka: število" for counts,
natural word choice, no English leftovers, one word per concept.
Rows marked **verbatim, leave** are fixed by the brief. They are listed for the owner, not for change.

## Term decisions (one word per concept)

| Concept | Used now | Use everywhere | Notes |
|---|---|---|---|
| checkout | "checkout" (checkout.strip, task1.priceLead, priceCheckout, task2.handLead), "blagajna" (checkout.demoNote, traps.origins) | **blagajna** | Leave "checkout" only in domain names and in verbatim trap title 1. |
| e-mail | "mail" (task2.lead, handLead, fenceLead, handEmails, emailsH), "e-mail" (Neža's role, verbatim) | **e-sporočilo** (the message), **e-pošta** (the channel) | "mail" is English slang. |
| click ID | "click ID" (tour, traps.sample), "Click ID" (myClick.clickId, visits.cols.clickId), "Klik" (checkout.clickId) | **click ID** mid-sentence, **Click ID** only at the start of a label | It is a platform term; keep it, but one spelling. checkout.clickId "Klik" reads as "a click", not the ID. |
| by hand | "Na roke" (arms, verbatim), "ročno" (states.manual, task1.handLead, task1.priceFenced) | **na roke** for the arm; "ročno" only where it does not mean the arm | states.manual "Nadaljuj ročno" next to the "Na roke" arm suggests it switches arms. |
| lander / page | task1.priceFenced "landerjev", task1.priceHand "strani" (same panel) | **lander** for a lander, **stran** only for a generic web page | Same panel uses both for the same thing. |
| seed data | "semenski podatki" (task1.breedsLead, noBreeds, task2.reportLead), "seme" (rentgen.notPulled) | **pripravljeni podatki** (or "seed podatki" in code font) | "Semenski" is a literal calque; a Slovenian reader thinks of seeds. |
| run | "Poženi", "Še ni pognano" (traps), "Zaženi seme" (rentgen) | **Zaženi / zagnano** | Both are correct; pick one. "Zaženi" is the standard UI verb. |
| flag / warning | "Zastavice" (traps.flags), "Opozorilo sproženo" / "Brez opozorila" (traps.outcome) | **opozorilo** | Same thing under two names in one panel. |
| close | tour.exit "Izhod", tour.close "Zapri" | **Zapri** for closing, **Končaj ogled** for leaving the tour | "Izhod" reads as a door sign. |
| demo / test buyer | checkout.demoH "demo kupca", myClick.order "Testno naročilo" | **testni** | "demo" does not decline as an adjective. |
| database waking | states.waking "Budim bazo …", errors.dbHint "se baza šele prebuja" | **Baza se prebuja …** | (states.waking is verbatim; see table.) |

## Strings

| Key | Current | Better | Why |
|---|---|---|---|
| skip | Na vsebino | Preskoči na vsebino | A skip link needs the verb; "Na vsebino" alone is unclear to screen-reader users. |
| meta.description | Interno orodje za izmišljeno znamko: vsaka prošnja marketinga na roke in z ograjo, napake ujamejo testi. | Interno orodje za izmišljeno znamko: vsako prošnjo marketinga izpelješ na roke ali z ograjo, napake ujamejo testi. | Verbless list; "in" should be "ali" (two alternatives). Uses ti like the rest. |
| hero.sub | Na roke se sledenje tiho pokvari. Tukaj vsako tako napako ujame test. | — | verbatim, leave. Reads well. |
| hero.primary | Pokaži mi · 90 s | — | verbatim, leave. Fine. |
| channel.messages[0] | Radi bi kampanjo s 25 različnimi landerji. … | — | verbatim, leave. "Radi bi" is first-person conditional and "landerji" English, but it is a quoted chat message, so natural. |
| channel.messages[1] | A lahko v mailu pokažemo popust … | — | verbatim, leave. "mailu" is fine in a quoted chat. |
| channel.messages[2] | … Do petka rabimo vse landerje … | — | verbatim, leave. "rabimo" is colloquial, fine in chat. |
| channel.messages role | e-mail | — | verbatim, leave. Elsewhere use "e-pošta". |
| states.waking | Budim bazo … | Baza se prebuja … | verbatim, leave. First-person ("I am waking") voice of the app; errors.dbHint already says "se baza prebuja". |
| states.manual | Nadaljuj ročno | Nadaljuj korak za korakom | verbatim, leave. "ročno" collides with the "Na roke" arm. |
| states.stepFailed | Ta korak ni uspel. Nič ni izgubljeno, lahko ga ponoviš. | — | verbatim, leave. Good. |
| states.sharedDone | Že izpeljano: stanje demo je skupno vsem obiskovalcem. Da vidiš korake še enkrat, spodaj izberi Ponastavi in ponovi. | Že izpeljano: stanje dema je skupno vsem obiskovalcem. Če želiš korake videti še enkrat, spodaj izberi »Ponastavi in ponovi«. | "demo" must decline (the app already says "v tem demu"). "Da vidiš" is a calque of "to see"; quote the button label with »«. |
| tour.captions.b | 25 kopij. Brez click ID-ja: {n}. Stara cena: {m}. | — | verbatim, leave. Good label style. |
| tour.captions.c | Zdaj isto prek infrastrukture: ena predloga, 25 pasem iz podatkov. | — | verbatim, leave. "prek infrastrukture" is vague; elsewhere the arm is "z ograjo". |
| tour.captions.d | Cena se spremeni enkrat. Vseh 25 strani jo prevzame samo. | Vseh 25 landerjev jo prevzame samodejno. | verbatim, leave. "samo" is ambiguous ("only" vs "by itself"); "strani" vs "landerji". |
| tour.captions.e / h | … click ID … / Click ID je shranjen … | — | verbatim, leave. English term, consistent with the term table. |
| tour.exit | Izhod | Končaj ogled | Reads like a door sign; the button ends the tour. |
| traps.notRun | Še ni pognano. | Še ni zagnano. | Match "Zaženi" (term table). |
| traps.run / runAll | Poženi / Poženi vse | Zaženi / Zaženi vse | One verb for "run" across the app (rentgen.notPulled uses "Zaženi"). |
| traps.titles[0] | Skok na checkout v in-app brskalniku | Skok na blagajno v vgrajenem brskalniku aplikacije | verbatim, leave. Two English leftovers ("checkout", "in-app"). |
| traps.titles[5] | Ime oglasa, ki ga parser ne prebere | Ime oglasa, ki ga razčlenjevalnik ne prebere | verbatim, leave. "parser" English; rentgen.wontParse already says "se ne razčleni". |
| traps.titles[7] | Naložen, a ne porablja | — | verbatim, leave. Fine for marketers. |
| traps.flags | Zastavice | Opozorila | Outcome labels in the same panel say "opozorilo". |
| traps.unexpected | NI kot napovedano | Drugače od napovedi | All-caps "NI" shouts and screen readers spell it; the label style carries the contrast. |
| traps.origins | … tudi če ta namestitev nima ločene domene za blagajno. | — | Good; this is the term to use everywhere. |
| traps.outcome.lint_rejected / lint_passed | Lint zavrne / Lint spusti | Lint zavrne / Lint spusti skozi | "spusti" alone means "drops"/"lets go"; task3.lead already says "spusti skozi". |
| task1.title | Naloga 1: 25 landerjev, en na pasmo | Naloga 1: 25 landerjev, eden za vsako pasmo | Standalone numeral is "eden", not "en"; "na pasmo" is a calque of "per breed". |
| task1.handLead | 25 kopij ene strani, ime pasme zamenjano ročno. Nato ista revizija kot za ograjo. | 25 kopij enega landerja, na vsaki ime pasme zamenjano na roke. Nato ista revizija kot za ograjo. | Term consistency (lander, na roke). |
| task1.gridLead | Vsaka povezava je klik iz oglasa: makri platforme so zapolnjeni z vzorčnimi ID-ji, kot bi jih zapolnila platforma. … | Vsaka povezava je klik iz oglasa: parametri platforme imajo vzorčne ID-je, kakršne vstavi platforma. … | "makri" is an English leftover (macros); "kot bi jih zapolnila" is a conditional and repeats "zapolnjeni". |
| task1.priceLead | … Strani in checkout jo preberejo ob prikazu. | … Landerji in blagajna jo preberejo ob prikazu. | Term consistency. |
| task1.priceCheckout | Checkout zdaj zaračuna | Blagajna zdaj zaračuna | English leftover. |
| task1.priceHand | Na roke: popravljenih ${edited} strani, na ${stillOld} je še stara cena. | Na roke popravljeni landerji: ${edited}. S staro ceno: ${stillOld}. | "oznaka: število" style like priceFenced right above; "strani" vs "landerjev"; "popravljenih 1 strani" breaks number agreement. |
| task1.breedsLead | Kampanja Gelenk-Fit, 21 dni, samo semenski podatki trgovine. … | Kampanja Gelenk-Fit, 21 dni, samo pripravljeni podatki trgovine. … | "semenski" calque (term table). |
| task1.noBreeds | Ni semenskih podatkov. | Ni pripravljenih podatkov. | Same. |
| task1.cols.cr | Konverzija | Stopnja konverzije | The column is a rate, not a conversion. |
| task1.steps.create_landers | Ustvari lander, funnel in slot v1 za vsako pasmo | Ustvari lander, lijak in slot v1 za vsako pasmo | "funnel" English; "lijak" is the usual Slovenian marketing term. "slot" is a product term, keep. |
| myClick.none | … Zapiše se, ko prideš prek povezave iz prijave. | — | Good. |
| myClick.clickIdNo | ni ga bilo | ni ga | Past tense where the card reports a current fact; shorter. |
| myClick.keeps | Shranjeno: pot, domena, s katere si prišel, in vrsta brskalnika. IP-ja ne shranjujemo. Vrstica se izbriše po 30 dneh. | Shranjeno: pot, domena napotitelja in vrsta brskalnika. IP-ja Ovčar ne shrani. Vrstica se izbriše po 30 dneh. | "si prišel" assumes a male reader; "ne shranjujemo" is first-person "we", which the rest of the UI avoids. |
| checkout.strip | Ovčar · checkout izmišljene trgovine Pfotik. Plačilo je navidezno. | Ovčar · blagajna izmišljene trgovine Pfotik. Plačilo je navidezno. | Term consistency. |
| checkout.clickId | Klik | Click ID | The row shows the ID, not a click; matches myClick and visits. |
| checkout.demoH | Ovčar · izberi demo kupca in kodo | Ovčar · izberi testnega kupca in kodo | "demo" does not decline as an adjective; matches "Testno naročilo". |
| checkout.beforeDiscount | povzetek zgoraj je pred popustom | znesek zgoraj je brez popusta | "pred popustom" is a calque of "before discount". |
| checkout.couponReasons.no_identity | brez kupca se ne da preveriti, ali je stranka nova | brez kupca ni mogoče preveriti, ali je stranka nova | "se ne da" is colloquial next to otherwise neutral reasons. |
| checkout.pixel | Piksel (stub) in CAPI: isti event_id | Piksel (nadomestek) in CAPI: isti event_id | "stub" English leftover. CAPI and event_id are technical names, keep. |
| visits.lead | Pravi obiski zadnjih 30 dni. Hranjeno je le to, kar pove kartica Tvoj klik. | Pravi obiski zadnjih 30 dni. Shranjeno je le to, kar navaja kartica »Tvoj klik«. | "Hranjeno" vs "Shranjeno" on the card it points to; quote the card name. |
| visits.cols.funnel | Funnel | Lijak | English leftover. |
| task2.lead | Isti mail, ista koda, dve izvedbi. … | Isto e-sporočilo, ista koda, dve izvedbi. … | "mail" (term table). |
| task2.handLead | Izvoz seznama na začetku, koda v vsakem mailu, checkout sprejme vsako veljavno kodo. | Izvoz seznama na začetku, koda v vsakem e-sporočilu, blagajna sprejme vsako veljavno kodo. | Two English leftovers. |
| task2.fenceLead | … Klaviyo dobi lastnost, segment in pogoj v mailu sledijo njej. … | … Klaviyo dobi lastnost, po njej se ravnata segment in pogoj v e-sporočilu. … | "sledijo njej" is a calque of "follow it" with wrong number (two subjects, dual); "mail". |
| task2.csv | Izvoz CSV ob ${at}, vrstic: ${rows} | Izvoz CSV ob ${at}. Vrstice: ${rows} | "oznaka: število" with a proper label; "vrstic: 1" breaks agreement. |
| task2.handEmails | Mailov s kodo: ${n} | E-sporočila s kodo: ${n} | "mail"; label in nominative, not genitive plural. |
| task2.emailsH | Isti mail, dva prejemnika | Isto e-sporočilo, dva prejemnika | "mail". |
| task2.statuses.first_time | prvi nakup | nova stranka | Statuses describe customers ("še ni kupila", "stalna stranka"); the report and coupon reason say "nove stranke". |
| task2.outboxH | Outbox proti Klaviyu | Izhodna vrsta za Klaviyo | "Outbox" English; "proti" means "against". |
| task2.reportLead | Semenski podatki: koda v oknu kampanje. | Pripravljeni podatki: koda v času kampanje. | "semenski" calque; "okno" (window) is a calque here. |
| task2.report.wouldHave | Strošek, če bi šli skozi | Strošek zavrnjenih poskusov | Conditional; label style says what it is. |
| task2.refunded | Stranka, katere edino naročilo je bilo vrnjeno, šteje kot stranka. Koda zanjo ne velja. | Stranka, katere edino naročilo je bilo vrnjeno, velja za obstoječo stranko. Koda zanjo ne velja. | "šteje kot stranka" is a calque and tautological ("a customer counts as a customer"). |
| task3.steps.translate | Prevod skozi glosar, ohranjeni žetoni, preverjanje ostankov in trditev | Prevod po glosarju, ohranjeni žetoni, preverjanje neprevedenih ostankov in trditev | "skozi glosar" calque of "through"; "ostankov" alone is unclear. Same in task3.fenceLead. |
| task3.fenceLead | Osnutek trga, prevod skozi glosar in lint, funneli in imena oglasov, revizija trga. … | Osnutek trga, prevod po glosarju in lint, lijaki in imena oglasov, revizija trga. … | "skozi", "funneli". |
| task3.steps.create_landers | Landerji, funneli in sloti | Landerji, lijaki in sloti | "funneli". |
| task3.steps.audit | Revizija trga, del | Revizija trga (delna) | "del" after a comma reads as a fragment. |
| task3.configOnly | Commit, ki doda it.json in njegove fiksture, se src/ ne dotakne. | Commit, ki doda it.json in testne podatke zanj, ne spremeni ničesar v src/. | "fiksture" English leftover; clearer verb. |
| rentgen.noData | Za ta trg mock Graph API nima vrstic. Odpri DE ali CH. | Za ta trg simulirani Graph API nima vrstic. Odpri DE ali CH. | "mock" English leftover. |
| rentgen.notPulled | Vrstice iz Mete še niso povlečene. Zaženi seme. | Vrstice iz Mete še niso prenesene. Zaženi polnjenje baze. | "povlečene" is a calque of "pulled" (the label is "Prenosi"); "seme" means a plant seed. |
| rentgen.verdict | Meta šteje ${meta} nakupov, trgovina ${store}. ${gap >= 0 ? `Razlika: ${gap}.` : `Trgovina jih našteje ${-gap} več.`} | Nakupi po Meti: ${meta}. Naročila v trgovini: ${store}. ${gap >= 0 ? `Razlika: ${gap}.` : `Trgovina jih našteje več: ${-gap}.`} | "${meta} nakupov" breaks agreement for 1–4; label style matches the gap table ("Nakupi po Meti"). |
| rentgen.gapLead | Razlika, razdeljena samo s tem, kar trgovina res vidi. | Razlika, razčlenjena samo po tem, kar trgovina res vidi. | "razdeljena s" means "divided by" (arithmetic). |
| rentgen.valueLead | Primerjajo se dnevi oglasa, kjer Meta in trgovina naštejeta enako nakupov. … | Primerjajo se dnevi oglasa, ko Meta in trgovina naštejeta enako število nakupov. … | "enako nakupov" is ungrammatical; "kjer" for time should be "ko". |
| rentgen.adsH | Oglasi, surovo | Oglasi: surovi podatki | Adverb "surovo" dangling. |
| rentgen.adCols.restated | Popravek med prenosi | Popravki med prenosi | Column lists changes across pulls, plural. |
| rentgen.dayCols.date | Dan računa | Dan (časovni pas računa) | "Dan računa" reads as "invoice day"; it means the day in the ad account's time zone. |
| rentgen.growing | star ${d} d, še raste | starost: ${d} d, še raste | "oznaka: število"; "star" is also gendered. |
| rentgen.pulls / dayCols.pulls | Prenosi | — | Fine; keep as the one term for "pull" (see notPulled). |
| errors.* | … | — | All good. |

Everything not listed was checked and reads naturally.
