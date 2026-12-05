import { createHash } from "node:crypto";
import { z } from "zod";
import type { markets, orders } from "@/db/schema";
import { purchaseValue } from "@/domain/order-value";
import { decimalString } from "@/sim/world";
import type { Fetcher } from "@/vendors/fetcher";
import { GRAPH_ORIGIN } from "./graph";

type Order = Pick<typeof orders.$inferSelect, "id" | "eventId" | "createdAt" | "currency" | "subtotalMinor" | "discountMinor" | "vatMinor" | "pack" | "productCode">;
type Market = Pick<typeof markets.$inferSelect, "metaPixelId" | "metaDatasetId">;

/**
 * One Purchase, two senders: the browser pixel and the Conversions API carry the same event_id
 * (order.eventId) and the same value, purchaseValue(order), so Meta keeps one and drops the other.
 * Values go out as decimal strings built from minor units (Graph coerces numeric strings).
 */
export const CapiEvent = z.object({
  event_name: z.literal("Purchase"),
  event_time: z.number().int(),
  event_id: z.string().min(1),
  action_source: z.literal("website"),
  event_source_url: z.string().optional(),
  user_data: z.object({ em: z.array(z.string()).optional(), fbc: z.string().optional(), fbp: z.string().optional() }),
  custom_data: z.object({
    currency: z.string().length(3),
    value: z.string().regex(/^\d+(\.\d+)?$/),
    order_id: z.string(),
    content_ids: z.array(z.string()),
    content_type: z.literal("product"),
    num_items: z.number().int(),
  }),
});
export type CapiEvent = z.infer<typeof CapiEvent>;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function buildCapiPurchase(o: Order, u: { emailNorm?: string | null; fbc?: string | null; fbp?: string | null; eventSourceUrl?: string }): CapiEvent {
  return {
    event_name: "Purchase",
    event_time: Math.floor(o.createdAt.getTime() / 1000),
    event_id: o.eventId,
    action_source: "website",
    ...(u.eventSourceUrl ? { event_source_url: u.eventSourceUrl } : {}),
    user_data: {
      ...(u.emailNorm ? { em: [sha256(u.emailNorm)] } : {}),
      ...(u.fbc ? { fbc: u.fbc } : {}),
      ...(u.fbp ? { fbp: u.fbp } : {}),
    },
    custom_data: {
      currency: o.currency,
      value: decimalString(purchaseValue(o)),
      order_id: o.id,
      content_ids: [o.productCode],
      content_type: "product",
      num_items: o.pack,
    },
  };
}

/** What the browser stub sends (the pixel's /tr parameters): same event_id, same value as CAPI. */
export function pixelPurchaseParams(o: Order, m: Market): URLSearchParams {
  return new URLSearchParams({
    id: m.metaPixelId,
    ev: "Purchase",
    eid: o.eventId,
    "cd[value]": decimalString(purchaseValue(o)),
    "cd[currency]": o.currency,
  });
}

/**
 * The CAPI adapter. It cannot exist without a test_event_code, and every request carries it, so
 * events only ever reach Test Events (memory/feedback_capi_test_code.md). There is no live path.
 */
export class CapiAdapter {
  constructor(private readonly o: { datasetId: string; testEventCode: string | undefined | null; graphVersion: string; fetcher: Fetcher; accessToken?: string }) {
    if (!o.testEventCode) throw new Error("CapiAdapter: refusing to construct without a test_event_code (no live CAPI path)");
  }

  async send(events: CapiEvent[]): Promise<{ events_received: number; messages: unknown[]; fbtrace_id: string }> {
    const body = { data: events, test_event_code: this.o.testEventCode };
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.o.accessToken) headers.authorization = `Bearer ${this.o.accessToken}`;
    const res = await this.o.fetcher(new Request(`${GRAPH_ORIGIN}/${this.o.graphVersion}/${this.o.datasetId}/events`, { method: "POST", headers, body: JSON.stringify(body) }));
    const json = (await res.json()) as { events_received: number; messages: unknown[]; fbtrace_id: string };
    if (!res.ok) throw new Error(`capi ${res.status}: ${JSON.stringify(json).slice(0, 200)}`);
    return json;
  }
}

/** The test code mock mode uses: the sink is not Meta, but the adapter still refuses to run without one. */
export const MOCK_TEST_EVENT_CODE = "TEST00000";

/** An outbox row's payload for meta_capi. */
export const CapiOutboxPayload = z.object({ datasetId: z.string().regex(/^\d+$/), event: CapiEvent });
export type CapiOutboxPayload = z.infer<typeof CapiOutboxPayload>;
