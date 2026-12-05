import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { carts, couponAttempts, customers, orders } from "@/db/schema";
import { task2Coupon, task2Market, TASK2_PRODUCT } from "@/task2/world";
import { synthDeps, testDb } from "../../tests/helpers";
import { placeOrder } from "./place";

// An enqueuer that fails for one buyer: everything the order transaction wrote must go with it.
vi.mock("@/vendors/klaviyo/enqueue", async (orig) => {
  const real = await orig<typeof import("@/vendors/klaviyo/enqueue")>();
  return {
    ...real,
    klaviyoEnqueue: async (tx: never, ctx: { emailNorm: string | null }) => {
      if (ctx.emailNorm?.startsWith("boom@")) throw new Error("outbox write failed");
      return real.klaviyoEnqueue(tx, ctx as never);
    },
  };
});

describe("the order transaction", () => {
  it("a failure after the coupon decision leaves no order, no redemption, no cart and an unchanged customer", async () => {
    const db = await testDb();
    const simRunId = `test-t2-${crypto.randomUUID().slice(0, 8)}`;
    const { deps } = synthDeps(db, simRunId);
    const market = await task2Market(db);
    const coupon = await task2Coupon(db);
    const email = `boom@${simRunId}.kunden.example`;
    await expect(placeOrder(deps, { m: market.pathPrefix.slice(1), p: TASK2_PRODUCT, pk: 1, key: `${simRunId}:k`, coupon: coupon.code }, null, email)).rejects.toThrow(
      "outbox write failed",
    );
    expect(await db.select().from(orders).where(eq(orders.simRunId, simRunId))).toEqual([]);
    expect(await db.select().from(couponAttempts).where(eq(couponAttempts.emailNorm, email))).toEqual([]);
    expect(await db.select().from(carts).where(eq(carts.emailNorm, email))).toEqual([]);
    expect(await db.select().from(customers).where(eq(customers.emailNorm, email))).toEqual([]);
  });
});
