# Where the build stands

Rule: read this first in a new session; update it at each ship line.
Shipped: SL1 (click path, traps, Task 1, Tvoj klik), SL2 (Task 2 coupon fence, Task 3 Italy, checkout buyers and codes, pixel+CAPI dedup, Rentgen, tour) and SL3 (/how, README v3 matrix, og image, live:capi-test and live:klaviyo-check, 36 screens, outbox lease, append-only snapshots, tour never resets, checkout retry, proxy 404), all on claude/adoring-euler-4nmp66.
Open after SL3 and its pre-deploy fixes: Rentgen and Tvoj klik show "Budim bazo" for ~0.5 s on a cold load; message 1 appears in the hero and again in the channel list (kept on purpose); live scripts never run against real Meta or Klaviyo; not deployed yet. Local Postgres can stop by itself between runs: `service postgresql start` before the gate.
Pre-deploy dry run (fresh DB: migrate, seed twice, every page, every button, nine traps, smoke, cron reset) passed on 2026-12-05.
Next: deploy (migrations 0000-0003, SHOP_ORIGIN, ADMIN_TOKEN), then stretch S1.
Lessons: QA caught both SL2 blockers that tests missed because the tests ran each task alone; anything a trap writes must be tagged so other tasks' scopes skip it. Fourteen parallel agents at once all hit the usage limit together: fewer, bounded agents finish more.
source: ship-3
