import type { PaidOrderEnqueuer } from "@/orders/paid";

/** Stub (contract frozen for SL2-F): enqueue the CAPI Purchase event, event_id = order.eventId. */
export const capiEnqueue: PaidOrderEnqueuer = async () => {};
