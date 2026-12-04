import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { auditRuns, markets } from "@/db/schema";

/**
 * The only way a market becomes live: record the audit run and, only if it passed, point the market at
 * it in the same transaction. The schema's composite FK + CHECK refuse any other path (PLAN D5).
 */
export async function recordMarketAudit(db: Db, marketCode: string, passed: boolean, results: unknown, at: Date) {
  return db.transaction(async (tx) => {
    const [run] = await tx.insert(auditRuns).values({ marketCode, scope: "market", passed, results, createdAt: at }).returning();
    if (!run) throw new Error("audit run insert failed");
    if (passed)
      await tx.update(markets).set({ status: "live", liveAuditRunId: run.id, liveAuditPassed: true }).where(eq(markets.code, marketCode));
    return run;
  });
}
