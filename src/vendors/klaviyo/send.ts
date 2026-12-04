import type { OutboxSender } from "@/outbox/drain";

/** Stub (contract frozen for SL2-D): send one klaviyo outbox row through the Klaviyo adapter. */
export const klaviyoSend: OutboxSender = async () => {
  throw new Error("klaviyo sender not built yet");
};
