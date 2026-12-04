import type { OutboxSender } from "@/outbox/drain";

/** Stub (contract frozen for SL2-F): send one meta_capi outbox row through the CAPI adapter. */
export const capiSend: OutboxSender = async () => {
  throw new Error("capi sender not built yet");
};
