# Copy rework: the 15 most important lines, before → after

Source: src/messages/sl.ts, rewritten to docs/copy/voice.md on 2026-12-05. No keys renamed or removed; no test asserted old copy.

| # | Key | Before | After |
|---|-----|--------|-------|
| 1 | hero.h1 | Tri prošnje iz marketinga. Dva načina, kako jih izpeljati. | Tri prošnje iz marketinga. Na roke pokvarijo sledenje, z Ovčarjem ne. |
| 2 | hero.sub | Na roke se sledenje tiho pokvari. Tukaj vsako tako napako ujame test. | Na roke se nakup ne šteje pravemu oglasu, popust dobi stalna stranka, nova država gre v živo s pokvarjenimi stranmi. Tukaj vidiš obe poti, z rezultati. |
| 3 | hero.framing | Demo ob prijavi: interno orodje za izmišljeno znamko. Vsi podatki so sintetični, razen tvojega klika. | Demo ob prijavi na delo. Znamka in podatki so izmišljeni, pravi je samo tvoj klik. |
| 4 | hero.primary | Pokaži mi · 90 s | Pokaži mi v 90 s |
| 5 | arms.fenced / arms.take | Z ograjo / Prevzamem | Z Ovčarjem / Naredi z Ovčarjem |
| 6 | outcomes.none | Nakup brez oglasa | Nakup se ne šteje nobenemu oglasu |
| 7 | nav | Kanal · Pasti · Rentgen | Prošnje · Napake · Rentgen |
| 8 | task1.handRun / fenceRun | Naredi na roke / Prevzamem | Naredi 25 strani na roke / Naredi 25 strani z Ovčarjem |
| 9 | task1.handResult | 25 kopij. Brez click ID-ja: 8. Stara cena: 6. | 25 kopij. Strani, kjer se nakup ne šteje oglasu: 8. Strani s staro ceno: 6. |
| 10 | task1.steps.create_landers | Ustvari lander, lijak in slot v1 za vsako pasmo | Ustvari landing stran za vsako pasmo |
| 11 | task2.fenceLead | Status stranke se posodobi v isti transakciji kot naročilo. Klaviyo dobi lastnost, po njej se ravnata segment in pogoj v e-sporočilu. Koda se preveri na strežniku. | Ko stranka kupi, Ovčar takoj posodobi njen status v Klaviyu. E-mail pokaže kodo samo novim, checkout jo preveri še enkrat. |
| 12 | task3.lead | Nov trg iz ene konfiguracijske datoteke. Trg gre v živo samo, če ga revizija spusti skozi. | Nova država iz ene datoteke z nastavitvami. V živo gre šele, ko gre skozi preverjanje. |
| 13 | traps.lead | Devet načinov, kako se klik izgubi med oglasom in naročilom. Vsako past poženeš v obeh izvedbah. | Devet mest, kjer se povezava med oglasom in nakupom pretrga. Vsako poženeš na roke in z Ovčarjem ter vidiš razliko. |
| 14 | tour.captions.h | Click ID je shranjen na strežniku. Nakup je pripisan oglasu. | Ovčar si klik zapomni na strežniku. Nakup se šteje oglasu. |
| 15 | rentgen.lead | Iste vrstice iz Mete v dveh pogledih. Marketing vidi zaokrožene številke. Rentgen pokaže zahtevo, surovi JSON in razliko do trgovine. | Meta proti tvoji trgovini: zakaj se številke ne ujemajo. Najprej številke, kot jih vidiš v Ads Managerju. Nato od kod razlika. |

Other sweeps across the file: "lander" → "landing stran", "revizija" → "preverjanje", "pripis" → "kateremu oglasu se šteje nakup", "blagajna" → "checkout", "sintetični" → "izmišljeni", "past" → "napaka", outbox/CAPI/event_id/transakcija hidden or replaced by plain outcomes. The /how page keeps its facts and decision numbers but drops developer terms (handler, mutant, outbox, slot, gate).
