# Glitch and clarity pass B: task screens (2026-12-05)

Walked /kanal, /kanal/1, /kanal/2, /kanal/3 and the tour ("Pokaži mi") at 390×844 and 1440×900 with
puppeteer-core. Screenshots in docs/qa/glitch-b/: `before-*` / `after-*` per viewport and route
(`-after-hand`, `-after-fence` = viewport right after pressing that button, `-done` = full page),
`tour-phone-*` (full tour run), `tour2-phone-*` (re-run from the Rentgen step after the fix).

| # | Issue (as a marketer sees it) | Fix | Files | Before → after |
|---|---|---|---|---|
| 1 | Every pending step showed a spinner at once while a job ran: looked like everything was stuck at the same time. | Only the step being worked on spins; later steps show an empty circle. | task/parts.tsx | before-laptop-kanal_1-done.png → after-laptop-kanal_1-done.png |
| 2 | Step list mixed plain titles with English server log lines (`25 breeds valid for DE (de-DE)`, retry counts). | Titles + icons stay; log lines, attempts and the "log is English" note move into one closed **Podrobnosti** under the list. Task 1 now uses the shared `Steps` component (its copy was a duplicate). | task/parts.tsx, task1/flow.tsx, task3/flow.tsx | before-laptop-kanal_1-done.png → after-laptop-kanal_1-done.png |
| 3 | Repeated audit steps numbered inconsistently ("1/5" on Task 1, bare "1…6" on Task 3). | Numbered "n/total" everywhere, total counted from the job. | task/parts.tsx | before-laptop-kanal_3-done.png → after-laptop-kanal_3-done.png |
| 4 | Error card printed raw log lines before the retry buttons. | Message + buttons first; log in closed Podrobnosti. | task/parts.tsx | (error path, no screenshot) |
| 5 | "Naredi na roke" / "Spremeni ceno" (Task 1) and "na roke" (Task 3) stayed clickable after the result showed; pressing again re-ran and showed the same thing: the button seemed to do nothing. | Button rests (disabled) once its result is on screen; reset re-enables it. The tour still works (it loads the page fresh). | task1/flow.tsx, task3/flow.tsx | after-phone-kanal_1-after-hand.png |
| 6 | On a phone the result rendered below the fold after a click; nothing visible changed. | `useReveal`: after a click on this page, the result scrolls into view if it is off-screen (smooth unless reduced motion). Not on page load. Cards and results have `scroll-mt-20` so the sticky header does not cover them. | task/parts.tsx, task1-3/flow.tsx | before-phone-kanal_2-after-fence.png → after-phone-kanal_2-after-fence.png |
| 7 | Task 2: a failed run showed its error card at the very top of the page, off-screen from the button pressed. | Error card shows inside the card whose button was pressed. | task2/flow.tsx | (error path) |
| 8 | Task 2 hand result opened with a raw CSV dump; the cost ("kupec, ki je že kupil, kodo unovči", redemptions, cost) came last. | Answer first (who redeemed, redemptions, cost, e-mails with code); CSV in Podrobnosti. | task2/flow.tsx | before-phone-kanal_2-done.png → after-phone-kanal_2-done.png |
| 9 | Task 2 Ovčar result opened with Klaviyo segment name and Liquid condition code. | The status flip (the answer) first; segment and template condition in Podrobnosti. | task2/flow.tsx | same |
| 10 | Task 2 e-mail badge showed the raw status `prospect`; attempts table showed raw status codes under each status. | Badge uses the translated status; raw code moved to a `title` tooltip. | task2/flow.tsx | same |
| 11 | Task 2 "Izhodna vrsta za Klaviyo": a long list of event IDs and dedup keys on the main page (worst on phone: ~40 % of the page). | Whole list in a closed "Podrobnosti: …" disclosure. | task2/flow.tsx | before-phone-kanal_2-done.png → after-phone-kanal_2-done.png |
| 12 | Task 1 hand result: a list of page slugs with check badges straight under the headline. | Headline + count stay; per-page list in Podrobnosti. Task 3 hand: the leak badges stay (they say what breaks), the English example lines go to Podrobnosti. | task1/flow.tsx, task3/flow.tsx | before/after-laptop-kanal_1-done.png, kanal_3-done.png |
| 13 | Landing-page grids (Task 1 and 3) printed an ad name under every link (`DE: SV - TSL - LAB - S001 …`), wrapping awkwardly. | Grid shows only the clickable page names; all ad names in one Podrobnosti list. | task1/flow.tsx, task3/flow.tsx | same |
| 14 | Task 3 market line showed locale and URL prefix (`it-IT · /it`). | Market code, currency, status, page count; locale/prefix in a tooltip. Line keeps its height before data loads, so the cards opened via `?arm=` no longer jump down by one line. | task3/flow.tsx | after-laptop-kanal_3.png |
| 15 | Task 3 "already done" note was mis-indented in the JSX (cosmetic). | Fixed. | task3/flow.tsx | n/a |
| 16 | "Ponastavi in začni znova" cleared everything but left the visitor at the bottom of an emptied page. | After reset the page scrolls to "Na roke"; the shared-done note state (`mine`) also resets. | task1-3/flow.tsx | n/a (reset not pressed: shared state) |
| 17 | Breed sales table on a phone: revenue and conversion columns hidden off the right edge (horizontal scroll). | Phone shows breed, orders, revenue; clicks and conversion from 640 px up. | app/kanal/[task]/page.tsx | before-phone-kanal_1-done.png → after-phone-kanal_1-done.png |
| 18 | Tour failed at step 9 (Rentgen): "Ta korak ni uspel". The click landed before the page's interactive part was ready, so nothing happened and the step timed out. | For steps that wait on something to appear, the tour clicks again every 2 s while the target is still enabled (busy/finished buttons are disabled, so nothing runs twice). Re-run from step 9 finished. | tour/driver.tsx | tour-phone-end.png → tour2-phone-end.png |

Seen, not fixed (outside brief B's files):
- Before this pass the console showed a hydration mismatch on `<header data-m-nav>` in src/components/shell.tsx (brief C); gone in the after-run, likely fixed there.
- Task 3 grid's first item is labelled "JF" (the product lander's name from data), not a breed; a data/copy question.
- Next.js dev badge ("N", "1 Issue") overlaps content in dev only.

Checks: `pnpm -s typecheck` and `pnpm -s lint` clean (23:32 UTC).
