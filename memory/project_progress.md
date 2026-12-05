# Where the build stands

Rule: read this first in a new session; update it at each ship line.
Shipped: SL1 (click path, traps, Task 1, Tvoj klik), SL2 (Task 2 coupon fence, Task 3 Italy, checkout buyers and codes, pixel+CAPI dedup, Rentgen, tour) and SL3 (/how, README v3 matrix, og image, live:capi-test and live:klaviyo-check, 36 screens, outbox lease, append-only snapshots, tour never resets, checkout retry, proxy 404), all on claude/adoring-euler-4nmp66.
Open after SL3: summary box shows the pre-discount total next to the discounted confirmation; Task 3 audit details and step logs in English; ad names wrap mid-token at 1440; footer says "različica dev" on prod (no VERCEL_GIT_COMMIT_SHA locally); Rentgen and Tvoj klik show "Budim bazo" for ~0.5 s; live scripts never run against real Meta or Klaviyo; not deployed yet.
Next: deploy (migrations 0000-0003, SHOP_ORIGIN, ADMIN_TOKEN), then stretch S1.
Lessons: QA caught both SL2 blockers that tests missed because the tests ran each task alone; anything a trap writes must be tagged so other tasks' scopes skip it. Fourteen parallel agents at once all hit the usage limit together: fewer, bounded agents finish more.
source: ship-3
