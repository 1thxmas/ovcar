/**
 * Read-only Klaviyo key check: GET /api/accounts with the real key and the adapter's revision.
 *   pnpm live:klaviyo-check
 * Needs KLAVIYO_API_KEY (env or .env.local). Refuses without it (exit 2). Writes nothing.
 * Not runnable from the build VM (no key, no route to a.klaviyo.com).
 */
import { KLAVIYO_REVISION, KlaviyoClient, KlaviyoError } from "../src/vendors/klaviyo/client";
import { networkFailureMessage, preflight } from "../src/vendors/meta/live-preflight";
import { networkFetcher } from "../src/vendors/fetcher";
import { loadEnv } from "./load-env";

const SCRIPT = "live:klaviyo-check";
loadEnv();
const pre = preflight(SCRIPT, ["KLAVIYO_API_KEY"], process.env);
if (!pre.ok) {
  console.error(pre.message);
  process.exit(2);
}

const client = new KlaviyoClient(networkFetcher, pre.values.KLAVIYO_API_KEY);
try {
  const r = await client.call<{ data: { id: string; attributes?: { contact_information?: { organization_name?: string } } }[] }>({ method: "GET", path: "/api/accounts" });
  const a = r.body?.data[0];
  console.log(`${SCRIPT}: key accepted (revision ${KLAVIYO_REVISION}); account ${a?.id ?? "?"} ${a?.attributes?.contact_information?.organization_name ?? ""}`.trim());
} catch (err) {
  console.error(err instanceof KlaviyoError ? `${SCRIPT}: Klaviyo refused: ${err.message.slice(0, 300)}` : networkFailureMessage(SCRIPT, err));
  process.exit(1);
}
