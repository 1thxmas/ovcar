# Where the build stands

Rule: read this first in a new session; update it at each ship line.
Shipped: SL1 (click path, traps, Task 1, Tvoj klik), SL2 (Task 2 coupon fence, Task 3 Italy, checkout buyers and codes, pixel+CAPI dedup, Rentgen, tour) and SL3 (/how, README v3 matrix, og image, live:capi-test and live:klaviyo-check, 36 screens, outbox lease, append-only snapshots, tour never resets, checkout retry, proxy 404), all on claude/adoring-euler-4nmp66.
Open after SL3 and its pre-deploy fixes: Rentgen and Tvoj klik show "Budim bazo" for ~0.5 s on a cold load; message 1 appears in the hero and again in the channel list (kept on purpose); live scripts never run against real Meta or Klaviyo; not deployed yet. Local Postgres can stop by itself between runs: `service postgresql start` before the gate.
Pre-deploy dry run (fresh DB: migrate, seed twice, every page, every button, nine traps, smoke, cron reset) passed on 2026-12-05.
Deployed 2026-12-05 to https://ovcar.vercel.app (Vercel project ovcar, Neon DB, functions in fra1, 60 s limit; deploy via create_deployment from this branch, production target; the project's production branch is main, never use it). Live job timeouts were US functions talking to a Frankfurt DB; fra1 fixed it (Task 2 went from a 30 s timeout to 2.3 s).
Copy rework 2026-12-05: every sl.ts string rewritten to docs/copy/voice.md (reader = e-com CEO/marketer, outcome first, technical detail behind a closed Podrobnosti). Glitch passes B and C fixed spinners, dead-looking buttons, mobile gaps, hydration badge, tour click race. Gate passes at d325a71.
Open: live Task 1 and 3 Ovčar runs not pressed after the region move (they change shared state); Task 3 grid's first page is labelled JF, not a breed; place.test Klaviyo assertion flaked once under the full suite; docs/qa/sl3-code-review.md lower findings and sl3-a11y.md lows still open.
Never run live tests that press shared buttons while the user is on the site.
Lessons: QA caught both SL2 blockers that tests missed because the tests ran each task alone; anything a trap writes must be tagged so other tasks' scopes skip it. Fourteen parallel agents at once all hit the usage limit together: fewer, bounded agents finish more.
source: ship-3
