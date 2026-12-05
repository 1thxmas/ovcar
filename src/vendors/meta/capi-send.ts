import { env } from "@/env";
import type { OutboxSender } from "@/outbox/drain";
import { CapiAdapter, CapiOutboxPayload, MOCK_TEST_EVENT_CODE } from "./capi";

/**
 * Send one meta_capi outbox row through the CAPI adapter. Mock mode uses the mock test code; test mode
 * needs a real test code, which is not wired into src/env.ts yet, so the adapter refuses to construct.
 */
export const capiSend: OutboxSender = async (row, f) => {
  const p = CapiOutboxPayload.parse(row.payload);
  const e = env();
  const adapter = new CapiAdapter({ datasetId: p.datasetId, testEventCode: e.META_CAPI_MODE === "mock" ? MOCK_TEST_EVENT_CODE : undefined, graphVersion: e.META_GRAPH_VERSION, fetcher: f });
  return adapter.send([p.event]);
};
