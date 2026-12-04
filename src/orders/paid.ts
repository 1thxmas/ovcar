import type { Db } from "@/db/client";
import type { orders, markets } from "@/db/schema";
import type { Origin } from "@/http/deps";
import { klaviyoEnqueue } from "@/vendors/klaviyo/enqueue";
import { capiEnqueue } from "@/vendors/meta/capi-enqueue";

/** A transaction handle or the db: both accept the same queries. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0] | Db;

export interface PaidOrderCtx {
  order: typeof orders.$inferSelect;
  market: typeof markets.$inferSelect;
  /** Normalised buyer email; null when checkout had no buyer identity. */
  emailNorm: string | null;
  origin: Origin;
  simRunId?: string;
  now: Date;
}

/** One enqueuer per destination. Each writes outbox rows with a dedup_key, so a replay writes nothing twice. */
export type PaidOrderEnqueuer = (tx: Tx, ctx: PaidOrderCtx) => Promise<void>;

/** Every destination, in order. D owns klaviyo/enqueue.ts, F owns meta/capi-enqueue.ts. */
const enqueuers: PaidOrderEnqueuer[] = [klaviyoEnqueue, capiEnqueue];

/**
 * Called by placeOrder inside the order transaction, after the order and customer rows are written.
 * Only enqueues; sending happens when the outbox is drained.
 */
export async function onOrderPaid(tx: Tx, ctx: PaidOrderCtx): Promise<void> {
  for (const fn of enqueuers) await fn(tx, ctx);
}
