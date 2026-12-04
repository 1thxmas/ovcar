import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { markets } from "@/db/schema";
import { recordMarketAudit } from "@/audit/golive";
import { testDb } from "./helpers";

describe("live only through a passing audit", () => {
  it("the schema refuses status=live without a passing audit run", async () => {
    const db = await testDb();
    await expect(db.execute(sql`UPDATE markets SET status = 'live', live_audit_run_id = NULL, live_audit_passed = NULL WHERE code = (SELECT code FROM markets LIMIT 1)`)).rejects.toThrow();
    await expect(
      db.execute(sql`WITH r AS (INSERT INTO audit_runs (market_code, scope, passed, results, created_at) VALUES ('X', 'market', false, '[]', now()) RETURNING id)
        UPDATE markets SET status = 'live', live_audit_run_id = (SELECT id FROM r), live_audit_passed = true WHERE code = (SELECT code FROM markets LIMIT 1)`),
    ).rejects.toThrow();
  });
  it("a failing audit leaves the market as it was", async () => {
    const db = await testDb();
    const [m] = await db.select().from(markets).limit(1);
    await db.update(markets).set({ status: "draft", liveAuditRunId: null, liveAuditPassed: null }).where(eq(markets.code, m!.code));
    await recordMarketAudit(db, m!.code, false, [], new Date());
    const [after] = await db.select().from(markets).where(eq(markets.code, m!.code));
    expect(after?.status).toBe("draft");
    await recordMarketAudit(db, m!.code, true, [], new Date());
    const [live] = await db.select().from(markets).where(eq(markets.code, m!.code));
    expect(live?.status).toBe("live");
  });
});
