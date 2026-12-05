# Glitch and clarity pass C (2026-12-05)

Screens: /, /pasti, /rentgen, /how, /prva-dva-tedna, /obiski, a lander via /go/de-jf-labrador and its checkout.
Viewports: 390×844 (phone) and 1440×900 (laptop). Screenshots in docs/qa/glitch-c/ (`before-*` from the
start of the pass, `after-*` at the end; `-m` phone, `-d` laptop).

## Fixed

1. **Dev "1 Issue" badge on every page (hydration mismatch).** The kit's motion.js sets `data-m-nav` on the
   header and `is-still is-entered` on the hero before React hydrates, so React logged an attribute mismatch on
   /, /rentgen, /obiski, /prva-dva-tedna. Fix: `suppressHydrationWarning` on the header (shell.tsx) and the hero
   section (page.tsx). After: no console errors on any C screen.
   Before: before-_rentgen-m.png (badge bottom left). After: after-_rentgen-m.png.
2. **/ phone: empty sand box under the hero message.** The hero window grew to fill the screen (`flex: 1`),
   leaving ~150px of empty beige under Tine's message. Fix (globals.css, phone only): the window hugs its message.
   Before: before-_-m.png. After: after-_-m.png.
3. **/ phone: ~450px blank gap in "Kanal" and "Pasti" sections.** The kit's `.g2m` class splits a section
   into two full screens on a phone; with short content that left a big empty band between "Tvoj klik" and the
   channel, and between the trap list and the trap picture. Fix: dropped `g2m` from both sections in page.tsx.
   Before: before-_-m.png. After: after-_-m.png.
4. **/ "Tvoj klik": raw data in the default view.** Path, referrer, browser, platform click ID went behind a
   closed "Podrobnosti"; the visible line is the answer (counted to an ad / not / where it is stored).
5. **/pasti: "Poženi" and "Poženi vse" seemed to do nothing.** A rerun gives the same badges, so nothing on screen
   changed. Fix: a "Pognano pravkar." line under each trap after a run in this visit; the row is `aria-live`.
   After: after-pasti-ran-m.png.
6. **/pasti: a trap with no stored result said "Še ni zagnano." while running.** It now says "Teče …".
   After: after-pasti-running-m.png.
7. **/pasti: developer words in the default view.** The run profile name (mono) left the row (kept as a hover
   title); "v naslednji različici" is no longer mono; the note about the two fictional domains moved behind
   "Podrobnosti".
8. **/pasti evidence sheet: facts, timeline, database rows open by default.** Each arm now shows only its result
   and "kot pričakovano / drugače"; facts, timeline and rows sit in a closed "Podrobnosti"; flags in a closed
   "Opozorila: n". After: after-pasti-sheet-m.png.
9. **/rentgen: three blue buttons, unclear which is the action.** The market switch and the "Ads Manager /
   Rentgen" switch used the primary (blue) style for the selected option, so they looked like actions next to
   "Pokaži, od kod razlika". Now switches are grey with a dark ring on the chosen option; the page has one blue
   button. Before: before-_rentgen-m.png. After: after-rentgen-top-m.png.
10. **/rentgen raw view opened on a raw Graph request.** The GET request and its parameters moved to the end of
    the view, inside a closed "Podrobnosti"; the view now opens on "Meta proti trgovini" (the answer).
    After: after-rentgen-raw-d.png.
11. **/rentgen: campaign IDs and ad-name grammar badges.** Campaign IDs (mono) removed from both campaign views;
    an ad name's parsed parts no longer render as 7 badges (a name that won't parse still shows its red badge
    and reason).
12. **/rentgen ads table: spend as `133.52`** (dot decimal, no currency) next to `245,16 CHF` in the same row.
    Spend now uses the account's currency format.
13. **/how: source paths and decision IDs.** Guarantee rows showed source paths like `src/...` (only screen links
    stay); decision IDs (D1…) are screen-reader only, kept as a hover title.
14. **/obiski (admin): six columns of IDs.** The default is one line per visit (time, source, browser, order
    result); the full table with landing and click ID is in a closed "Podrobnosti". The anonymous view still
    renders no `<table>` (smoke check).
15. **Checkout result: attribution reason, click ID, pixel/CAPI note, ad name open by default.** The Ovčar box now
    shows one line ("Nakup se šteje: …"), the rest in a closed "Podrobnosti"; the shop's own order number stays.
    After: after-checkout-paid-m.png.

## Seen, not fixed (outside brief C's files)

- A checkout reached from /go/de-jf-labrador in headless Chrome reports "ni sledi klika" (no ad). Likely the
  click capture skips headless/bot user agents on purpose; not verified (API code, out of scope).
- The lander itself (src/landers) looked fine at both sizes; not edited (brief: no lander edits).
- /prva-dva-tedna renders a fixed markdown file; only the hydration fix (1) applied.

## Proof

- `pnpm -s typecheck`: clean. `pnpm -s lint`: clean.
- No horizontal overflow at 390 or 1440 on any C screen; no console errors after fix 1.
