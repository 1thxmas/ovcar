/**
 * Send one synthetic Purchase to Meta's Test Events through the real CAPI adapter.
 *   pnpm live:capi-test
 * Needs META_CAPI_TEST_EVENT_CODE, META_DATASET_ID and META_ACCESS_TOKEN (env or .env.local).
 * Refuses without them (exit 2). The adapter itself refuses without a test_event_code, so this can only
 * ever reach Test Events, never a live dataset (memory/feedback_capi_test_code.md).
 * Not runnable from the build VM (no keys, no route to graph.facebook.com).
 */
import { buildCapiPurchase, CapiAdapter } from "../src/vendors/meta/capi";
import { networkFailureMessage, preflight } from "../src/vendors/meta/live-preflight";
import { networkFetcher } from "../src/vendors/fetcher";
import { loadEnv } from "./load-env";

const SCRIPT = "live:capi-test";
loadEnv();
const pre = preflight(SCRIPT, ["META_CAPI_TEST_EVENT_CODE", "META_DATASET_ID", "META_ACCESS_TOKEN"], process.env);
if (!pre.ok) {
  console.error(pre.message);
  process.exit(2);
}
const v = pre.values;
if (!/^\d+$/.test(v.META_DATASET_ID!)) {
  console.error(`${SCRIPT}: META_DATASET_ID must be the numeric dataset id.`);
  process.exit(2);
}

const now = new Date();
const id = `live-capi-test-${now.getTime()}`;
const event = buildCapiPurchase(
  { id, eventId: id, createdAt: now, currency: "EUR", subtotalMinor: 2990, discountMinor: 0, vatMinor: 413, pack: 1, productCode: "JF" },
  { emailNorm: "capi-test@example.test" },
);
const adapter = new CapiAdapter({
  datasetId: v.META_DATASET_ID!,
  testEventCode: v.META_CAPI_TEST_EVENT_CODE,
  graphVersion: process.env.META_GRAPH_VERSION?.trim() || "v26.0",
  fetcher: networkFetcher,
  accessToken: v.META_ACCESS_TOKEN,
});

try {
  const r = await adapter.send([event]);
  console.log(`${SCRIPT}: events_received=${r.events_received} fbtrace_id=${r.fbtrace_id} event_id=${id}`);
  console.log(`Open Events Manager > Test Events with code ${v.META_CAPI_TEST_EVENT_CODE} to see it.`);
} catch (err) {
  console.error(err instanceof Error && err.message.startsWith("capi ") ? `${SCRIPT}: Meta refused: ${err.message}` : networkFailureMessage(SCRIPT, err));
  process.exit(1);
}
