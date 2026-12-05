import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { coupons, customers, markets } from "@/db/schema";
import { DAY, VirtualClock } from "@/domain/clock";
import type { Deps } from "@/http/deps";
import { couponFixtures, type DemoBuyer } from "@/orders/buyers";
import { normEmail } from "@/orders/email";
import { placeOrder } from "@/orders/place";
import { refundOrder } from "@/orders/refund";
import { sourceMarketConfig } from "@/markets/config";
import { enqueueProfileSync } from "@/vendors/klaviyo/enqueue";

/** Task 2 runs in the source market on Gelenk-Fit. */
export const TASK2_PRODUCT = "JF";
export const TASK2_PACK = 1;
/** sim_run_id of the seeded coupon campaign; distinct from the store-lens world so its reports are untouched. */
export const TASK2_SEED_RUN = "sim-task2";

export async function task2Market(db: Db) {
  const cfg = sourceMarketConfig();
  const [m] = await db.select().from(markets).where(eq(markets.code, cfg.code));
  if (!m) throw new Error("source market missing; seed first");
  return m;
}

/** The new-customer coupon (the first new_customer_only fixture). */
export async function task2Coupon(db: Db) {
  const fx = couponFixtures().find((c) => c.rule === "new_customer_only");
  if (!fx) throw new Error("no new_customer_only coupon in fixtures/task2/coupons.json");
  const [c] = await db.select().from(coupons).where(eq(coupons.code, fx.code));
  if (!c) throw new Error("coupon missing; seed first");
  return c;
}

export async function insertCoupons(db: Db, at: Date) {
  for (const c of couponFixtures())
    await db
      .insert(coupons)
      .values({ code: c.code, rule: c.rule, type: c.type, valueBp: c.valueBp ?? null, valueMinor: c.valueMinor ?? null, validFrom: new Date(at.getTime() - c.validFromDaysBeforeSeed * DAY), validTo: null })
      .onConflictDoNothing();
}

/** Place one order through the real order path (no click token, no visitor). */
export async function order(deps: Deps, market: { pathPrefix: string }, email: string, opts: { key: string; coupon?: string; pack?: number }) {
  return placeOrder(deps, { m: market.pathPrefix.slice(1), p: TASK2_PRODUCT, pk: opts.pack ?? TASK2_PACK, ovc: "", key: opts.key, coupon: opts.coupon }, null, email);
}

/**
 * Bring a demo buyer to their fixture state through the real order path: past paid orders spread
 * between `from` and `until`, the last `refunded` of them refunded. A buyer with no history gets a
 * prospect row. Then their profile is queued for Klaviyo as of `until`.
 */
export async function replayBuyer(deps: Deps, market: typeof markets.$inferSelect, b: DemoBuyer, email: string, from: Date, until: Date, keyPrefix: string = String(deps.simRunId)) {
  const clock = new VirtualClock(from);
  const d = { ...deps, clock };
  const n = b.history.paidOrders;
  const step = Math.floor((until.getTime() - from.getTime()) / (n + 1));
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    clock.advance(step);
    const r = await order(d, market, email, { key: `${keyPrefix}:${b.id}:h${i}` });
    if (!("orderId" in r)) throw new Error(`history order for ${b.id} failed: ${r.error}`);
    ids.push(r.orderId);
  }
  for (const id of ids.slice(n - b.history.refunded)) await refundOrder(deps.db, id);
  await deps.db.insert(customers).values({ emailNorm: email, origin: deps.origin }).onConflictDoNothing({ target: customers.emailNorm });
  const [c] = await deps.db.select().from(customers).where(eq(customers.emailNorm, email));
  if (!c) throw new Error(`customer ${b.id} missing`);
  await enqueueProfileSync(deps.db, c, market, until, { origin: deps.origin, simRunId: deps.simRunId });
  return c;
}

export const buyerEmail = (b: DemoBuyer) => normEmail(b.email);
