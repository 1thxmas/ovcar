import type { Deps } from "@/http/deps";
import { drainDestination } from "@/outbox/drain";
import { klaviyoFetcher } from "./mock";

/** Drain only the klaviyo rows (optionally one sim run's). */
export const drainKlaviyo = (deps: Deps, opts: { simRunId?: string; limit?: number } = {}) => drainDestination(deps.db, deps.clock, "klaviyo", klaviyoFetcher(deps), opts);
