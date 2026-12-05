import type { Db } from "@/db/client";
import { DAY, HOUR, VirtualClock } from "@/domain/clock";
import { Prng } from "@/domain/prng";
import type { Deps } from "@/http/deps";
import { demoBuyers } from "@/orders/buyers";
import { normEmail } from "@/orders/email";
import { buyerEmail, insertCoupons, order, replayBuyer, task2Coupon, task2Market, TASK2_SEED_RUN } from "@/task2/world";
import { KlaviyoClient } from "@/vendors/klaviyo/client";
import { drainKlaviyo } from "@/vendors/klaviyo/drain";
import { klaviyoFetcher } from "@/vendors/klaviyo/mock";
import { PROSPECT_SEGMENT } from "@/vendors/klaviyo/payloads";

/** Shoppers of the seeded coupon campaign; the share who had bought before it started. */
const SHOPPERS = 24;
const RETURNING_SHARE = 0.3;
const SECOND_TRY_SHARE = 0.15;

/**
 * Coupons, the fixed demo buyers in their fixture states, and three weeks of the new-customer coupon
 * campaign (the report reads these seed rows). Every order goes through placeOrder, so customers,
 * coupon attempts and the outbox are written exactly as a checkout writes them; Klaviyo is the mock.
 */
export async function seedTask2(db: Db, at: Date): Promise<void> {
  await insertCoupons(db, at);
  const market = await task2Market(db);
  const coupon = await task2Coupon(db);
  const deps = (clock: VirtualClock): Deps => ({ db, clock, secret: "seed", shopOrigin: "", checkoutOrigin: "", origin: "seed", simRunId: TASK2_SEED_RUN });

  for (const b of demoBuyers()) await replayBuyer(deps(new VirtualClock(at)), market, b, buyerEmail(b), new Date(at.getTime() - 60 * DAY), at);

  const rng = new Prng(20261202);
  const windowStart = coupon.validFrom.getTime();
  for (let i = 0; i < SHOPPERS; i++) {
    const email = normEmail(`kunde${String(i + 1).padStart(3, "0")}@kunden.example`);
    const key = (s: string) => `${TASK2_SEED_RUN}:${i}:${s}`;
    if (rng.chance(RETURNING_SHARE)) {
      const before = new VirtualClock(windowStart - rng.int(25, 80) * DAY);
      for (let k = rng.int(1, 2); k > 0; k--) {
        await order(deps(before), market, email, { key: key(`p${k}`) });
        before.advance(rng.int(3, 15) * DAY);
      }
    }
    const t = new VirtualClock(windowStart + rng.int(0, Math.floor((at.getTime() - windowStart) / HOUR) - 2) * HOUR);
    await order(deps(t), market, email, { key: key("c1"), coupon: coupon.code, pack: rng.pick([1, 1, 3]) });
    if (rng.chance(SECOND_TRY_SHARE)) {
      t.advance(HOUR);
      await order(deps(t), market, email, { key: key("c2"), coupon: coupon.code });
    }
  }

  const d = deps(new VirtualClock(at));
  await new KlaviyoClient(klaviyoFetcher(d)).ensureSegment(PROSPECT_SEGMENT);
  for (let round = 0; round < 10; round++) if ((await drainKlaviyo(d, { simRunId: TASK2_SEED_RUN, limit: 100 })).sent === 0) break;
}
