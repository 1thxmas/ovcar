import { and, asc, eq, lt } from "drizzle-orm";
import { outbox } from "@/db/schema";
import type { Deps } from "@/http/deps";
import { drainOutbox, MAX_ATTEMPTS } from "@/outbox/drain";
import { klaviyoFetcher } from "./mock";

/**
 * Drain only the klaviyo rows (optionally one sim run's), through drainOutbox, so a destination this
 * caller has no fetcher for is never touched and never burns an attempt.
 */
export async function drainKlaviyo(deps: Deps, opts: { simRunId?: string; limit?: number } = {}) {
  const rows = await deps.db
    .select({ id: outbox.id })
    .from(outbox)
    .where(
      and(
        eq(outbox.destination, "klaviyo"),
        eq(outbox.status, "pending"),
        lt(outbox.attempts, MAX_ATTEMPTS),
        opts.simRunId ? eq(outbox.simRunId, opts.simRunId) : undefined,
      ),
    )
    .orderBy(asc(outbox.createdAt))
    .limit(opts.limit ?? 50);
  if (!rows.length) return { sent: 0, failed: 0 };
  return drainOutbox(deps.db, deps.clock, { klaviyo: klaviyoFetcher(deps) }, { ids: rows.map((r) => r.id), limit: rows.length });
}
