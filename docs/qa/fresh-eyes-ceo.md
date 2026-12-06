# Ovčar: first-visit review (CEO persona, 390x844 phone)

## 1. What I thought it was
- **After 15 s:** Some internal tool where "Ovčar" does three marketing requests better than doing them "by hand", but the subhead ("Nakup se ne šteje oglasu, popust dobi stalna stranka, nova država se pokvari.") reads like a list of my problems. I could not tell whether it is a product, a Shopify app, an agency or a CV. "pravi je samo tvoj klik" made no sense.
- **After the tour (about 40 s, not 90):** It's about Meta attribution: links and landing pages built by hand lose the click, so the sale isn't credited to the ad, and Ovčar keeps it. The tour skipped requests 2 and 3, and half of it was me looking at empty modals and red/green pills.
- **At the end:** A job applicant's demo of a tracking setup (landers, click IDs, Klaviyo discount gating, Meta vs shop reconciliation) for a fake dog-supplement brand. The checkout made it click: I bought via an "ad" link and it said "Nakup se šteje oglasu". It's still unclear what I would actually buy or hire, and how this connects to my Shopify.
- **Keep clicking after screen 1?** Only because a candidate sent it. Cold, no. The first screen says "it breaks by hand and not with us" but doesn't say what "it" is or what money I lose. There's no number and no "this is for brands that run Meta ads on Shopify". The chat card with "Na roke / Naredi z Ovčarjem" looks like a decision I'm being asked to make before I know the stakes.

## 2. Ten most confusing moments (worst first)

1. **Home, hero.** "Tri prošnje marketinga. Na roke se pokvarijo, z Ovčarjem ne." + "Nakup se ne šteje oglasu, popust dobi stalna stranka, nova država se pokvari."
   I didn't know what breaks, why I should care, or what Ovčar is. The subhead lists three failures with no subject.
   Fix: "Ko marketing hitro naredi novo landing stran, popust ali državo, se nakupi nehajo šteti oglasom. Ovčar poskrbi, da Meta in trgovina štejeta isto." Then add one line of stakes, for example "Pri 25 landing straneh se je 8 nakupov izgubilo."

2. **Napake page, trap 9.** "Na roke: Zgodovina oglasa ostane skupaj" (red) / "Z Ovčarjem: Zgodovina oglasa razpade na dva dela" (green) (i-pasti9-run.png).
   This is the exact opposite of trap 7, where "razpade na dva dela" is the red, bad outcome. It looks like a bug or like Ovčar loses here. Nowhere does it say why splitting is good this time.
   Fix: say the outcome in business terms. Na roke: "Poročilo pripiše stari strani klike nove strani (0 / 5)". Z Ovčarjem: "Vsaka stran ima svoje klike (3 / 2)". Don't reuse the trap 7 phrase with the colours flipped.

3. **"Kaj se je zgodilo" modal (all traps).** It opens nearly empty ("Na roke: …" + a collapsed "Podrobnosti"; t10.png, t14.png). When expanded it's raw developer output: "statsKey (stream, slot_no)", "clicksServedLanderA", "a new visitor clicks the ad", "302 to /de/t9-cffa82291b-a", "Zapisi v bazi visitors visitor" (i-pasti9-what-open.png).
   A CEO gets nothing from this. It's English, mixed with Slovenian, and full of DB keys.
   Fix: two or three plain Slovenian sentences per arm, for example "5 ljudi je kliknilo oglas. 3 so videli staro stran, 2 novo. Poročilo na roke je vseh 5 pripisalo novi strani." Put the log behind "Tehnični zapis".

4. **Prošnja 2 (discount) results contradict each other.** After "Pošlji kampanjo na roke": "Unovčenja: 5 · Strošek popusta: 26,20 €". Below it, the summary says "Na roke: unovčenja, strošek 27 · 240,48 €" (i-k2hand-a-full.png).
   Which one is it, 5 or 27? Nothing says one is my simulated run and the other is the whole fictional campaign. "Prihranjen popust 71,91 €" vs "Strošek popusta" also needs maths.
   Fix: one comparison table with columns "Na roke | Z Ovčarjem" and rows "Popust dobile stalne stranke", "Strošek popusta". Label the scale: "tvoj poskus (5 kupcev)" vs "cela kampanja (21 dni)".

5. **Prošnja 2, the "Poskusi s kodo" table.** Paul "Status prej: nova stranka" → "zavrnjena: koda je samo za nove stranke". Same for Mia.
   It reads as a new customer refused a new-customer code, which looks like a bug. "nova stranka" is used to mean "just bought once", which is the opposite of everyday usage. Also "Paul: edino naročilo vrnila" uses the feminine form for Paul.
   Fix: use "še ni kupila" → "prvi nakup opravljen" (or "že kupila"), never "nova stranka" for someone who already bought. The code message becomes "koda je samo za tiste, ki še niso kupili". Change Paul to "vrnil".

6. **Prošnja 1 and 3, the Ovčar button.** "Naredi 25 strani z Ovčarjem" is greyed out, with "To je že narejeno. Demo si deliš z drugimi obiskovalci. Če želiš korake videti znova, spodaj klikni »Ponastavi in začni znova«." Italy already shows "Trg: IT · EUR v živo" before I did anything.
   The main action is disabled on arrival, and "sharing a demo with other visitors" sounds like I could break someone's demo. I didn't dare to press reset.
   Fix: let me replay it privately ("Pokaži znova"). Or say: "Že narejeno. Spodaj vidiš rezultat: 25 strani v živo, 0 napak."

7. **Prošnja 1, "Naredi 25 strani na roke".** Clicking it changes nothing visible, because the red result was already there before the click (i-k1hand-a.png vs i-k1hand-b.png). "Strani, ki ne gredo skozi preverjanje: 12" sits next to "8" and "6", which don't add up to 12, and I couldn't tell how they overlap.
   Fix: hide the result until clicked, or show "Pognano pravkar". Make it one sentence: "12 od 25 strani ima napako: 8 ne pripiše nakupa oglasu, 6 ima staro ceno (2 obe)."

8. **Rentgen.** Name "Rentgen", plus "Prenosi iz Mete: 10", "clicks / inline / LPV / naši", "7-day click / 1-day view", "Dnevi, ki se še spreminjajo", "Primerljivi dnevi: 12", "Meta / trgovina 118,0 %".
   I do know Ads Manager, but "Prenosi" (downloads?) and "naši" mean nothing to me. The headline "13 vs 14, razlika −1" contradicts "Meta 708 CHF vs trgovina 600 CHF (13 vs 13)" a few lines later.
   Fix: rename it to "Meta vs trgovina". Lead with the one finding in words: "Meta poroča 18 % več prihodka, kot ga vidi trgovina, pri enakem številu nakupov." Rename "Prenosi iz Mete" to "Uvozi podatkov iz Mete" and "naši" to "kliki, ki jih je zabeležila trgovina". Drop "inline/LPV" or explain them.

9. **Home, "Tvoj klik".** "Tvoj klik še ni zapisan. Zapiše se, ko prideš prek povezave iz prijave." and "pravi je samo tvoj klik".
   I did come from the link the applicant sent, and it still says "not recorded", so it looks broken. I didn't understand what "my click" has to do with anything.
   Fix: "Ta demo zabeleži tudi tvoj obisk, tako kot bi oglas. Če pridete iz prijave, ga vidiš tukaj." Or drop it from the hero entirely.

10. **Tour steps 6 and 8 and the Napake page labels.** The tour opens modals that show only headings (t10.png, t14.png) and keeps them open for about 8 s. Trap labels use jargon: "Povezava ima UTM-je, ID klika pa ne", "Preusmeritev izgubi gclid", "Oglas je naložen, a ne porablja", "Checkout v in-app brskalniku". Results like "Podatki o kliku izgubljeni" don't say what that costs me.
    Fix: one money line per trap, for example "Nakup gre v 'direct', Meta oglas izgleda slabši, kot je." Rename "Preusmeritev izgubi gclid" to "Preusmeritev izbriše oznako Google klika". Give the modal steps one sentence of content or skip them.

Also noted (lower priority): Prošnja 1 says "Izdelek Senior-Vital", but the sales table and landers are "Gelenk-Fit". "Pokaži mi v 90 s" took about 40 s and covered only request 1. "Poženi vse" doesn't say what it will do or how long it takes. "Odpri Italijo na roke" is still clickable after Italy is already "v živo".

## 3. Broken / glitchy
- **Trap 9 colour/label inversion** looks like a bug next to trap 7 (i-pasti9-run.png, p-pasti-full.png).
- **Tour modals look empty.** There's a big blank area with collapsed "Podrobnosti" (t10.png, t12.png, t14.png, t16.png).
- **Tour starts mid-page.** Step 1 says "Najprej na roke", but the hand result is already shown and the page is scrolled into the middle. The request header is cut off (t00.png).
- **Expanded trap details** dump English dev logs and DB rows (i-pasti9-what-open.png).
- **Prošnja 2 numbers conflict:** 5 / 26,20 € vs 27 / 240,48 € (i-k2hand-a-full.png).
- **"Naredi 25 strani na roke"** gives no visible feedback on click (i-k1hand-a.png, i-k1hand-b.png).
- **Home "Tvoj klik še ni zapisan"** shows even when you arrive from the shared link (01-home-full.png).
- **Version string changed mid-session** (footer "različica 9262437" on home, "124584f" a minute later), so a redeploy happened while I was clicking.
- **Big empty band under the hero chat card** on the first screen (01-home.png). It looks like content failed to load.
- **Lander URL exposes a long `ovc=` token**, and there's no product image on the lander (s1-lander.png). For a supplement page shown to a CEO, it looks unfinished.
