import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SECRET, testDb } from "../../tests/helpers";
import { trap } from "./t6";

describe("trap 6: an ad name the parser can't read", () => {
  it("by hand: orders with no script or hook, no flag; fenced: lint rejects with reason and fix, ingest flags wont_parse", async () => {
    const db = await testDb();
    const r = await trap.run({ db, simRunId: `t6-${randomUUID()}`, secret: SECRET });
    expect(r.byHand).toMatchObject({ outcome: "no_flag", asExpected: true, facts: { orders: 2, ordersWithScriptAndHook: 0 } });
    expect(r.fenced).toMatchObject({ outcome: "lint_rejected", asExpected: true, facts: { lintRejected: 2, ordersWithScriptAndHook: 2, wontParseFlags: 2 } });
    expect(r.fenced.facts.enDashReason).toContain("U+2013");
    expect(r.fenced.facts.unknownProductReason).toContain('unknown product code "GF"');
    expect(r.flags.map((f) => f.kind)).toEqual(["wont_parse", "wont_parse"]);
    // The flags belong to the fenced arm's ads only.
    const fencedAds = r.fenced.rows.filter((x) => x.table === "ad_instances").map((x) => x.id);
    expect(r.flags.every((f) => fencedAds.includes(f.subject))).toBe(true);
    expect(r.byHand.rows.some((x) => x.table === "flags")).toBe(false);
    expect(r.byHand.timeline.length).toBeGreaterThan(3);
  });
});
