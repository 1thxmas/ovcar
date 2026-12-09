# Where the build stands

Rule: read this first in a new session; update it at each ship line.
Shipped: SL1 (click path, traps, Task 1, Tvoj klik), SL2 (Task 2 coupon fence, Task 3 Italy, checkout buyers and codes, pixel+CAPI dedup, Rentgen, tour) and SL3 (/how, README v3 matrix, og image, live:capi-test and live:klaviyo-check, 36 screens, outbox lease, append-only snapshots, tour never resets, checkout retry, proxy 404), all on claude/adoring-euler-4nmp66.
Open after SL3 and its pre-deploy fixes: Rentgen and Tvoj klik show "Budim bazo" for ~0.5 s on a cold load; message 1 appears in the hero and again in the channel list (kept on purpose); live scripts never run against real Meta or Klaviyo; not deployed yet. Local Postgres can stop by itself between runs: `service postgresql start` before the gate.
Pre-deploy dry run (fresh DB: migrate, seed twice, every page, every button, nine traps, smoke, cron reset) passed on 2026-12-05.
Deployed 2026-12-05 to https://ovcar.vercel.app (Vercel project ovcar, Neon DB, functions in fra1, 60 s limit; deploy via create_deployment from this branch, production target; the project's production branch is main, never use it). Live job timeouts were US functions talking to a Frankfurt DB; fra1 fixed it (Task 2 went from a 30 s timeout to 2.3 s).
Copy rework 2026-12-05: every sl.ts string rewritten to docs/copy/voice.md (reader = e-com CEO/marketer, outcome first, technical detail behind a closed Podrobnosti). Glitch passes B and C fixed spinners, dead-looking buttons, mobile gaps, hydration badge, tour click race. Gate passes at d325a71.
Open: live Task 1 and 3 Ovčar runs not pressed after the region move (they change shared state); Task 3 grid's first page is labelled JF, not a breed; place.test Klaviyo assertion flaked once under the full suite; docs/qa/sl3-code-review.md lower findings and sl3-a11y.md lows still open.
Never run live tests that press shared buttons while the user is on the site.
Live pass 2026-12-06: the Task 1 and 3 jobs had been stuck since the iad1 timeouts (a click resumes a running job). From fra1 each finishes in about 11 s. The tour runs 10 steps in 82 s with no errors at 390. Shipped: a step claim with lease (code review #4), last paid click beats an old tab's token (#5), a fresh-eyes CEO review (docs/qa/fresh-eyes-ceo.md) with fixes for the hero, plain trap stories, trap 9 labels, statuses, Task 2 scale and the Rentgen labels. After any live test, reset tasks 1 to 3 via the /api/taskN/reset POSTs so the next visitor starts clean.
Done after the fresh-eyes review: an inline SVG product tin on landers (no image request), the tour shows request 2 in place of trap 3 (still 10 steps, 82 s), Task 1's Gelenk-Fit sales table says why it is there. Still open: the lander URL shows the long ovc token (by design: it carries the click).
Lessons: QA caught both SL2 blockers that tests missed because the tests ran each task alone; anything a trap writes must be tagged so other tasks' scopes skip it. Fourteen parallel agents at once all hit the usage limit together: fewer, bounded agents finish more.
source: ship-3

## 2026-12-06: guided path
- Owner asked whether a stranger knows where to click. Screens were clear; the route between them was not.
- Added: arm cards numbered "1. Na roke" / "2. Z Ovčarjem", one how-to line under each request message, and a NextStep strip (src/components/shell.tsx, strings in sl.path) on /kanal/1-3, /pasti and /rentgen: five stops, "Korak x od 5", one Naprej button; the last stop points to /how.
- A secondary "go alone" link in the home hero broke check:mobile at 390×664 (buttons pushed below the fold); dropped it.
- Deployed 3f27e04; live tour passes 10/10; tasks reset.

## 2026-12-07: plain copy, ready to send
- Owner asked for "way simpler" copy that says what the tool does, internal-tool tone, before sending applications.
- Hero is now "Vsak nakup ostane pri pravem oglasu." + "Interno orodje za spletno trgovino. Naredi, kar prosi marketing, in ne izgubi, kateri oglas je prinesel nakup." Framing line says the button is an automatic tour.
- Every "Na roke" lead starts "Kot se dela običajno: ..."; Ovčar leads say what it does in one sentence. Nav "Rentgen" is now "Meta proti trgovini"; traps are "Devet pogostih napak".
- The "Tvoj klik" card is hidden when the visit has no click (it explained an absence).
- Longer hero broke check:mobile at 390×664 twice; the hero copy is at its length limit.
- Deployed f8cf5b0; live tour 10/10; tasks reset. Verdict given: send as is; the message matters more than more site work.

## 2026-12-07: tour as a live product demo
- Owner wanted the 90 s button to feel like an animated product demo that clicks around on its own, but stays usable.
- The tour already clicked real buttons; added in src/components/tour/driver.tsx: a ghost cursor that glides to each target (position kept across page loads), a tap ripple, a glow ring on the target and then on the result, a progress bar and animated captions on the bar.
- A real tap or click outside the bar pauses the tour, clears the cursor and glow, and says so (sl.tour.pausedByYou); "Nadaljuj" reruns that step. Reduced motion turns the animation off.
- Deployed 0273aed; live tour 85.6 s, pause/resume verified on a phone viewport; tasks reset.
- Local Postgres in the container stops between sessions: run `service postgresql start` before dev.

## 2026-12-07: pre-send QA on live
- All routes 200 (unknown ids 404), no Vercel runtime errors in 24 h, health ok on 0273aed.
- Every task button works; "Poženi vse" runs all nine traps in 3 s; ad click → lander → checkout credits ad42 with the code; regular and refunded-only buyers get the code refused with a plain reason.
- Tour 85.6 s with cursor; tap-to-pause verified; header fits at 1024 and 768. Tasks reset, Italy back to "še ne obstaja".
- Open blocker: GitHub repo 1thxmas/petstile-demo is private and main is behind the claude branch, so "Koda na GitHubu" and /how source links 404 for outsiders. Tracked files scanned: no secrets or personal data. Owner decides on visibility.
- buttons.mjs traps-all wait selector is wrong (script bug); use runall.mjs instead.

## 2026-12-09: less text, faster tour
- Owner: tour waits too long; after each click there is "slop text" (this vs that, long sentences). Simplification means fewer words, not just plainer words.
- Each button now gives one result line (red by hand, green with Ovčar). Finished step lists fold into "Vsi koraki narejeni." + Koraki; the task 2 e-mails, attempts table and Klaviyo queue sit behind one "Poglej e-maila in poskuse s kodo"; the campaign report is three rows; the Italy failure list is folded; the breed table shows the top 5 + "Ostalih 20 pasem". The duplicate page lead under each request title is gone; how-to is "Klikni 1, nato 2."; trap stories are one line each.
- Words after clicking every button: request 2 from 522 to 115, request 3 from 312 to 133.
- Tour: dwell 4.8 s, cursor 480 ms, short captions; live 52 s, button now "Pokaži mi v 60 s".
- Deployed 70b410c; pause/resume verified; tasks reset. The repo is still private (footer GitHub link 404s for outsiders).

## 2026-12-09: reflection
- Owner asked whether the demo reads as "intuitive person who picks good solutions and uses AI to build them". My verdict: the problem choice and the late product calls (guided path, live demo, cutting text) read as judgment; the volume (tests, mutants, D1-D74, build log) and the /how page, which tells the AI's build story rather than the owner's decisions, pull towards "AI made a lot". Suggested reframing /how around the owner's four or five decisions; not done yet.
- 2026-12-09: /how now opens with "Kaj sem izbral in zakaj", first person in Luka's voice, sourced from docs/BRIEF.md (problem, both arms, what was left out, click-or-watch demo, cut copy, Claude Code wrote the code and Luka directed it). Old AI-centric lead replaced. Still open: repo private and main behind, so /how source links 404 for outsiders.
- 2026-12-09: Luka types straight double quotes " ", never » «. Applied to his /how section; rule added to the luka-voice skill (local synced copy).
- 2026-12-09: /how "Kaj sem izbral in zakaj" replaced with Luka's own rewrite (typo/comma fixes only), incl. model line (Opus 5.5 medium builder, Fable 5.2 High for planning/spec).
- 2026-12-09 pre-submit review fixes: tour resets Task 1 on ?tour=1 then reloads (old "never reset" rule overruled by owner); hero shows a "Tvoj klik" notice linking to the card; duplicate Tine message removed from #kanal; Task 1 hand result names overlap ("2 z obema"), price-edit line reworded; Rentgen opens on DE; hero buttons never faded during entrance.
- 2026-12-09: removed the line-carries-colour scroll moment on home #pasti (blank band until scrolled).
- 2026-12-09: main fast-forwarded to bd04582 (default branch main now current). Making the repo public is blocked from this session (proxy refuses settings writes); Luka must flip visibility in GitHub settings.
- 2026-12-09: repo renamed to 1thxmas/ovcar; DEFAULT_REPO updated.
- 2026-12-09: repo 1thxmas/ovcar is public (raw README served without auth); main = latest. Ready to submit.
