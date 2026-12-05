import { eq } from "drizzle-orm";
import { customers, outbox } from "@/db/schema";
import type { Origin } from "@/http/deps";
import type { PaidOrderEnqueuer, Tx } from "@/orders/paid";
import { placedOrder, profileImport } from "./payloads";

type Customer = typeof customers.$inferSelect;

/**
 * On order paid, inside the order transaction: the profile upsert (customer_status, paid_orders_count,
 * first_order_at as just written) and the Placed Order event. Dedup keys name the order, so replaying
 * the hook writes nothing twice. An order without a buyer identity has no profile to update.
 */
export const klaviyoEnqueue: PaidOrderEnqueuer = async (tx, ctx) => {
  if (!ctx.emailNorm) return;
  const [c] = await tx.select().from(customers).where(eq(customers.emailNorm, ctx.emailNorm));
  if (!c) return;
  const tag = { destination: "klaviyo", createdAt: ctx.now, origin: ctx.origin, simRunId: ctx.simRunId };
  await tx
    .insert(outbox)
    .values([
      { ...tag, kind: "profile_upsert", payload: profileImport(c, ctx.market), dedupKey: `klaviyo:profile_upsert:order:${ctx.order.id}` },
      { ...tag, kind: "placed_order", payload: placedOrder(ctx.order, c.emailNorm), dedupKey: `klaviyo:placed_order:${ctx.order.id}` },
    ])
    .onConflictDoNothing({ target: outbox.dedupKey });
};

/**
 * Push a customer's current state without an order (a prospect Klaviyo has not seen yet). Keyed by
 * email and paid-order count, so the same state is enqueued once.
 */
export async function enqueueProfileSync(
  tx: Tx,
  c: Customer,
  market: Parameters<typeof profileImport>[1],
  now: Date,
  tag: { origin: Origin; simRunId?: string },
): Promise<void> {
  await tx
    .insert(outbox)
    .values({
      destination: "klaviyo",
      kind: "profile_upsert",
      payload: profileImport(c, market),
      dedupKey: `klaviyo:profile_upsert:sync:${c.emailNorm}:${c.paidOrdersCount}`,
      createdAt: now,
      ...tag,
    })
    .onConflictDoNothing({ target: outbox.dedupKey });
}
