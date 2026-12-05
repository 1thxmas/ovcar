import type { Deps } from "@/http/deps";
import { env } from "@/env";
import { drainDestination } from "@/outbox/drain";
import { inProcess, networkFetcher } from "@/vendors/fetcher";
import { handleMockCapi } from "./mock-capi";

/** Mock mode answers in process; test mode goes out, where capiSend still refuses without a test code. */
export const capiFetcher = (deps: Deps) => (env().META_CAPI_MODE === "mock" ? inProcess((req) => handleMockCapi(req, deps, {})) : networkFetcher);

/** Send one order's server Purchase now (best effort: the outbox keeps it otherwise). */
export const drainOrderCapi = (deps: Deps, eventId: string) => drainDestination(deps.db, deps.clock, "meta_capi", capiFetcher(deps), { dedupKeys: [`meta_capi:purchase:${eventId}`] });
