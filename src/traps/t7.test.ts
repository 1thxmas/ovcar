import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { adNameHistory } from "@/db/schema";
import { SECRET, testDb } from "../../tests/helpers";
import { trap } from "./t7";

describe("trap 7: renaming a live ad", () => {
  it("by hand: grouping by name splits history; fenced: one creative row across a rename and two ad sets, rename flagged", async () => {
    const db = await testDb();
    const r = await trap.run({ db, simRunId: `t7-${randomUUID()}`, secret: SECRET });
    expect(r.byHand).toMatchObject({ outcome: "rows_split", asExpected: true, facts: { orders: 5, rowsByName: 2, ordersPerRow: "3 + 2", renameFlagged: false } });
    expect(r.fenced).toMatchObject({
      outcome: "rows_merged",
      asExpected: true,
      facts: { orders: 5, healedRows: 1, asReportedRows: 2, adIdsInCreative: 2, renameFlagged: true, namesInHistory: 2 },
    });
    // Not keyed on ad_id alone: two ad_ids (two ad sets) aggregate into one creative.
    expect(String(r.fenced.facts.creativeKey)).toMatch(/^JF\|TSL\|BOR\|S21\|H2\|MK$/);
    expect(r.flags).toHaveLength(1);
    expect(r.flags[0]).toMatchObject({ kind: "renamed_live_ad", detail: { from: expect.stringMatching(/V1$/), to: expect.stringMatching(/V2$/) } });
    const hist = await db.select().from(adNameHistory).where(eq(adNameHistory.adId, r.flags[0]!.subject));
    expect(hist).toHaveLength(2);
  });
});
