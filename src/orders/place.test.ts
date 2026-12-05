import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { carts, couponAttempts, customers, orders, outbox } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { purchaseValue } from "@/domain/order-value";
import { createDispatcher } from "@/http/router";
import { task2Coupon, task2Market, TASK2_PRODUCT } from "@/task2/world";
import { CHECKOUT, synthDeps, testDb } from "../../tests/helpers";
import { demoBuyers } from "./buyers";
import { evaluateCoupon, statusFor } from "./coupon";
import { normEmail } from "./email";
import { KlaviyoClient } from "@/vendors/klaviyo/client";
import { klaviyoFetcher } from "@/vendors/klaviyo/mock";
import { onOrderPaid } from "./paid";
import { placeOrder } from "./place";
import { refundOrder } from "./refund";

const run = () => `test-t2-${crypto.randomUUID().slice(0, 8)}`;
const mail = (id: string) => `${id}@${crypto.randomUUID().slice(0, 8)}.kunden.example`;

async function ctx() {
  const db = await testDb();
  const simRunId = run();
  const { deps, clock } = synthDeps(db, simRunId);
  const market = await task2Market(db);
  const coupon = await task2Coupon(db);
  const m = market.pathPrefix.slice(1);
  const buy = (email: string, key: string, withCoupon = true) =>
    placeOrder(deps, { m, p: TASK2_PRODUCT, pk: 1, key: `${simRunId}:${key}`, coupon: withCoupon ? coupon.code : undefined }, null, email);
  const cust = async (email: string) => (await db.select().from(customers).where(eq(customers.emailNorm, email)))[0];
  return { db, deps, clock, market, coupon, simRunId, buy, cust };
}

describe("email and coupon rules", () => {
  it("normalises an email to one identity", () => {
    expect(normEmail("  Lena.Berger+neu@Kunden.EXAMPLE ")).toBe("lena.berger@kunden.example");
    expect(() => normEmail("no-at-sign")).toThrow();
  });
  it("status follows paid orders; the rule bites only when fenced", () => {
    expect([0, 1, 2, 5].map(statusFor)).toEqual(["prospect", "first_time", "rebuyer", "rebuyer"]);
    const c = { code: "X", rule: "new_customer_only", type: "percent", valueBp: 1500, valueMinor: null, validFrom: new Date(0), validTo: null };
    const now = new Date(1_000);
    expect(evaluateCoupon(c, { status: "rebuyer", paidOrdersCount: 2 }, 3490, now)).toEqual({ accepted: false, reason: "not_new_customer", discountMinor: 524 });
    expect(evaluateCoupon(c, { status: "rebuyer", paidOrdersCount: 2 }, 3490, now, "hand")).toEqual({ accepted: true, reason: "ok", discountMinor: 524 });
    expect(evaluateCoupon(c, null, 3490, now).reason).toBe("no_identity");
    expect(evaluateCoupon(undefined, null, 3490, now).reason).toBe("unknown_code");
    expect(evaluateCoupon({ ...c, validTo: new Date(500) }, { status: "prospect", paidOrdersCount: 0 }, 3490, now).reason).toBe("expired");
  });
});

describe("placeOrder with a new-customer coupon", () => {
  it("rejects a rebuyer and accepts a prospect, each decided inside the order transaction", async () => {
    const { db, buy, cust, coupon } = await ctx();
    const rebuyer = mail("rebuyer");
    expect("orderId" in (await buy(rebuyer, "h1", false))).toBe(true);
    expect("orderId" in (await buy(rebuyer, "h2", false))).toBe(true);
    expect((await cust(rebuyer))?.status).toBe("rebuyer");

    const rej = await buy(rebuyer, "c1");
    expect(rej).toMatchObject({ error: "coupon_rejected", coupon: { accepted: false, reason: "not_new_customer" }, customerStatus: "rebuyer" });
    const [ra] = await db.select().from(couponAttempts).where(eq(couponAttempts.emailNorm, rebuyer));
    expect(ra).toMatchObject({ code: coupon.code, accepted: false, reason: "not_new_customer", customerStatus: "rebuyer", orderId: null });
    expect(ra?.discountMinor).toBeGreaterThan(0); // what it would have cost
    expect((await cust(rebuyer))?.paidOrdersCount).toBe(2);

    const prospect = mail("prospect");
    const ok = await buy(prospect, "c1");
    if (!("orderId" in ok)) throw new Error(JSON.stringify(ok));
    expect(ok.coupon).toMatchObject({ accepted: true, reason: "ok" });
    expect(ok.customerStatus).toBe("first_time");
    const [o] = await db.select().from(orders).where(eq(orders.id, ok.orderId));
    const c = await cust(prospect);
    const [pa] = await db.select().from(couponAttempts).where(eq(couponAttempts.emailNorm, prospect));
    // one transaction wrote all of it: the attempt names the order, the order names the customer
    expect(pa).toMatchObject({ accepted: true, orderId: ok.orderId, customerStatus: "prospect" });
    expect(o).toMatchObject({ customerId: c?.id, coupon: coupon.code, discountMinor: pa?.discountMinor });
    expect(o!.totalMinor).toBe(o!.subtotalMinor - o!.discountMinor + o!.shippingMinor);
    expect(purchaseValue(o!)).toBe(o!.subtotalMinor - o!.discountMinor - o!.vatMinor);
    expect(c).toMatchObject({ paidOrdersCount: 1, status: "first_time", firstOrderAt: o!.createdAt });
    // the order, profile upsert and Placed Order are queued in the same transaction
    const box = await db.select().from(outbox).where(eq(outbox.dedupKey, `klaviyo:placed_order:${ok.orderId}`));
    expect(box).toHaveLength(1);
  });

  it("a concurrent double redemption by one prospect grants one discount", async () => {
    const { db, buy, cust } = await ctx();
    const prospect = mail("double");
    const rs = await Promise.all([buy(prospect, "a"), buy(prospect, "b"), buy(prospect, "c")]);
    expect(rs.filter((r) => "orderId" in r)).toHaveLength(1);
    expect(rs.filter((r) => "error" in r && r.error === "coupon_rejected")).toHaveLength(2);
    const attempts = await db.select().from(couponAttempts).where(eq(couponAttempts.emailNorm, prospect));
    expect(attempts.filter((a) => a.accepted)).toHaveLength(1);
    expect(attempts.filter((a) => !a.accepted).map((a) => [a.reason, a.customerStatus])).toEqual([
      ["not_new_customer", "first_time"],
      ["not_new_customer", "first_time"],
    ]);
    expect((await cust(prospect))?.paidOrdersCount).toBe(1);
  });

  it("a double submit with one key places one order and redeems once", async () => {
    const { db, buy } = await ctx();
    const prospect = mail("twice");
    const [a, b] = await Promise.all([buy(prospect, "same"), buy(prospect, "same")]);
    expect("orderId" in a && "orderId" in b && a.orderId === b.orderId).toBe(true);
    expect(await db.select().from(couponAttempts).where(and(eq(couponAttempts.emailNorm, prospect), eq(couponAttempts.accepted, true)))).toHaveLength(1);
    expect(await db.select().from(carts).where(eq(carts.emailNorm, prospect))).toHaveLength(1);
  });

  it("a customer whose only order was refunded still counts as a customer", async () => {
    const { buy, cust, clock } = await ctx();
    const email = mail("refunded");
    const first = await buy(email, "o1", false);
    if (!("orderId" in first)) throw new Error("first order failed");
    clock.advance(DAY);
    expect(await refundOrder((await testDb()), first.orderId)).toBe(true);
    expect(await cust(email)).toMatchObject({ paidOrdersCount: 1, status: "first_time" });
    expect(await buy(email, "c1")).toMatchObject({ error: "coupon_rejected", coupon: { reason: "not_new_customer" } });
  });

  it("replaying onOrderPaid writes nothing twice", async () => {
    const { db, buy, market, deps } = await ctx();
    const email = mail("replay");
    const r = await buy(email, "o1");
    if (!("orderId" in r)) throw new Error("order failed");
    const [o] = await db.select().from(orders).where(eq(orders.id, r.orderId));
    const mine = () => db.select().from(outbox).where(eq(outbox.simRunId, deps.simRunId!));
    const before = await mine();
    expect(before.map((x) => x.kind).sort()).toEqual(["placed_order", "profile_upsert", "purchase"]);
    const c = { order: o!, market, emailNorm: email, origin: deps.origin, simRunId: deps.simRunId, now: deps.clock.now() };
    await onOrderPaid(db, c);
    await db.transaction((tx) => onOrderPaid(tx, c));
    expect((await mine()).map((x) => x.id).sort()).toEqual(before.map((x) => x.id).sort());
  });

  it("checkout takes a demo buyer by id and a coupon, never a typed email", async () => {
    const { db, market, simRunId } = await ctx();
    const { deps } = synthDeps(db, simRunId);
    const dispatch = createDispatcher(deps);
    const post = (body: unknown) => dispatch(new Request(`${CHECKOUT}/api/checkout`, { method: "POST", body: JSON.stringify(body) }));
    const base = { m: market.pathPrefix.slice(1), p: TASK2_PRODUCT, pk: 1 };
    const rebuyer = demoBuyers().find((b) => b.role === "rebuyer")!;
    const res = await post({ ...base, key: `${simRunId}:k1`, buyer: rebuyer.id, coupon: "willkommen15" });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: "coupon_rejected", coupon: { reason: "not_new_customer" } });
    expect((await post({ ...base, key: `${simRunId}:k2`, buyer: "nobody" })).status).toBe(422);
    expect((await post({ ...base, key: `${simRunId}:k3`, email: "typed@example.com" })).status).toBe(200); // extra field ignored, no identity
    const unknown = await post({ ...base, key: `${simRunId}:k4`, coupon: "FREE100" });
    expect(await unknown.json()).toMatchObject({ coupon: { reason: "unknown_code" } });
    const [att] = await db.select().from(couponAttempts).where(and(eq(couponAttempts.simRunId, simRunId), eq(couponAttempts.reason, "unknown_code")));
    expect(att?.code).toBe("?"); // the typed text is not kept
    // the seeded prospect redeems through checkout, and the profile update reaches Klaviyo right after
    const prospect = demoBuyers().find((b) => b.role === "prospect")!;
    const visit = `${simRunId}:visit-a`;
    const ok = await post({ ...base, key: `${simRunId}:k5`, visit, buyer: prospect.id, coupon: "WILLKOMMEN15" });
    expect(await ok.json()).toMatchObject({ coupon: { accepted: true }, customerStatus: "first_time" });
    const [o] = await db.select({ email: customers.emailNorm }).from(orders).innerJoin(customers, eq(customers.id, orders.customerId)).where(eq(orders.idempotencyKey, `${simRunId}:k5`));
    const [profile] = await new KlaviyoClient(klaviyoFetcher(deps)).profiles([o!.email!]);
    expect(profile?.properties).toMatchObject({ customer_status: "first_time", paid_orders_count: 1 });
    // The buyer is a copy per checkout visit (QA, ship 2): within the visit the code is spent, another visit starts fresh.
    expect((await post({ ...base, key: `${simRunId}:k6`, visit, buyer: prospect.id, coupon: "WILLKOMMEN15" })).status).toBe(422);
    expect(await (await post({ ...base, key: `${simRunId}:k7`, visit: `${simRunId}:visit-b`, buyer: prospect.id, coupon: "WILLKOMMEN15" })).json()).toMatchObject({ coupon: { accepted: true } });
  });
});
