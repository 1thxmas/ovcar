import { eq } from "drizzle-orm";
import { clicks, outbox } from "@/db/schema";
import type { PaidOrderEnqueuer } from "@/orders/paid";
import { buildCapiPurchase, type CapiOutboxPayload } from "./capi";

/** Enqueue the CAPI Purchase event, event_id = order.eventId. The dedup key makes a replay write nothing. */
export const capiEnqueue: PaidOrderEnqueuer = async (tx, ctx) => {
  const [c] = ctx.order.attributedClickId
    ? await tx.select({ fbc: clicks.fbc, fbp: clicks.fbp }).from(clicks).where(eq(clicks.id, ctx.order.attributedClickId))
    : [];
  const payload: CapiOutboxPayload = {
    datasetId: ctx.market.metaDatasetId,
    event: buildCapiPurchase(ctx.order, { emailNorm: ctx.emailNorm, fbc: c?.fbc, fbp: c?.fbp }),
  };
  await tx
    .insert(outbox)
    .values({ destination: "meta_capi", kind: "purchase", payload, dedupKey: `meta_capi:purchase:${ctx.order.eventId}`, createdAt: ctx.now, origin: ctx.origin, simRunId: ctx.simRunId ?? null })
    .onConflictDoNothing({ target: outbox.dedupKey });
};
