import { and, eq } from "drizzle-orm";
import { orders } from "@/db/schema";
import type { Tx } from "./paid";

/**
 * Refund a paid order. Decision (brief §8 Task 2): the customer row is not touched. A buyer whose only
 * order was refunded has still bought once, so they stay a customer and the new-customer coupon stays
 * closed to them; otherwise "buy, refund, buy again with the discount" would be a way around it.
 */
export async function refundOrder(db: Tx, orderId: string): Promise<boolean> {
  const r = await db
    .update(orders)
    .set({ status: "refunded" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "paid")))
    .returning({ id: orders.id });
  return r.length > 0;
}
