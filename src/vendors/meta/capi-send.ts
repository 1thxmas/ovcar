import { env, type Env } from "@/env";
import type { OutboxSender } from "@/outbox/drain";
import { CapiAdapter, CapiOutboxPayload, MOCK_TEST_EVENT_CODE } from "./capi";

/**
 * The test_event_code a send carries. Mock mode uses the mock code against the in-repo sink; test mode
 * uses META_CAPI_TEST_EVENT_CODE and, when it is unset or blank, yields undefined so the adapter refuses
 * to construct. There is no mode without a code (memory/feedback_capi_test_code.md).
 */
export function capiTestEventCode(e: Pick<Env, "META_CAPI_MODE" | "META_CAPI_TEST_EVENT_CODE">): string | undefined {
  if (e.META_CAPI_MODE === "mock") return MOCK_TEST_EVENT_CODE;
  const code = e.META_CAPI_TEST_EVENT_CODE?.trim();
  return code ? code : undefined;
}

/** Send one meta_capi outbox row through the CAPI adapter, always with a test_event_code. */
export const capiSend: OutboxSender = async (row, f) => {
  const p = CapiOutboxPayload.parse(row.payload);
  const e = env();
  const adapter = new CapiAdapter({ datasetId: p.datasetId, testEventCode: capiTestEventCode(e), graphVersion: e.META_GRAPH_VERSION, fetcher: f });
  return adapter.send([p.event]);
};
