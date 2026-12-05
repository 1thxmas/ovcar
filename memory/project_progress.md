# Where the build stands

Rule: read this first in a new session; update it at each ship line.
Shipped: SL1 (click path, traps, Task 1, Tvoj klik) and SL2 (Task 2 coupon fence, Task 3 Italy, checkout buyers and codes, pixel+CAPI dedup, Rentgen, tour), both on claude/adoring-euler-4nmp66.
Open after SL2: the demo state is shared (the tour resets Task 1 for everyone; two tours at once can leave the price unchanged); a repeated checkout returns the paid order without saying so; Rentgen's campaign ratio uses comparable days while the row shows full totals; outbox rows left in sending after a crash are never re-queued; /kanal/4 answers 200 with not-found content; META_CAPI_TEST_EVENT_CODE is not wired; insights_snapshots has no append-only trigger.
Lessons: QA caught both SL2 blockers that tests missed because the tests ran each task alone; anything a trap writes must be tagged so other tasks' scopes skip it.
source: ship-2
