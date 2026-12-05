import type { OutboxSender } from "@/outbox/drain";
import { KlaviyoClient, type KlaviyoRequest } from "./client";

/** Send one klaviyo outbox row: the stored request goes out as is through the adapter. Throws on a vendor error. */
export const klaviyoSend: OutboxSender = async (row, f) => {
  const r = await new KlaviyoClient(f).call(row.payload as KlaviyoRequest);
  return { status: r.status, body: r.body };
};
