import { describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { funnels, slotVersions, streams } from "@/db/schema";
import { swapSlot } from "@/http/slots";
import { trapCtx } from "../../tests/helpers";
import { CLICKS_AFTER, CLICKS_BEFORE, trap } from "./t9";

describe("trap 9: swapping a lander in a slot", () => {
  it("by hand the old clicks merge into the new lander; fenced each lander keeps its own count", async () => {
    const ctx = await trapCtx(9);
    const r = await trap.run(ctx);
    expect(r.profile).toBe("none");

    // Both arms really served the same traffic: 3 clicks to lander A, then 2 to lander B.
    for (const arm of [r.byHand, r.fenced]) expect(arm.facts).toMatchObject({ clicksServedLanderA: CLICKS_BEFORE, clicksServedLanderB: CLICKS_AFTER });

    expect(r.byHand).toMatchObject({ outcome: "rows_merged", asExpected: true, facts: { reportedLanderA: 0, reportedLanderB: CLICKS_BEFORE + CLICKS_AFTER } });
    expect(r.fenced).toMatchObject({ outcome: "rows_split", asExpected: true, facts: { reportedLanderA: CLICKS_BEFORE, reportedLanderB: CLICKS_AFTER } });
    expect(r.fenced.rows.filter((x) => x.table === "clicks")).toHaveLength(CLICKS_BEFORE + CLICKS_AFTER);

    // Fenced slot history: v1 still names lander A and is closed; v2 names lander B and is open.
    const slug = String(r.fenced.rows.find((x) => x.table === "funnels")!.id);
    const [s] = await ctx.db.select().from(streams).innerJoin(funnels, eq(funnels.slug, streams.funnelSlug)).where(eq(funnels.slug, slug));
    const versions = await ctx.db.select().from(slotVersions).where(eq(slotVersions.streamId, s!.streams.id)).orderBy(asc(slotVersions.version));
    expect(versions.map((v) => [v.version, v.landerId, v.validTo !== null])).toEqual([
      [1, r.byHand.rows.find((x) => x.summary.endsWith(`${r.fenced.facts.landerA}`))!.id, true],
      [2, r.byHand.rows.find((x) => x.summary.endsWith(`${r.fenced.facts.landerB}`))!.id, false],
    ]);
    expect(versions[0]!.validTo!.getTime()).toBe(versions[1]!.validFrom.getTime());
  });

  it("swapSlot never rewrites a version and refuses a slot with no open version", async () => {
    const ctx = await trapCtx(9);
    const r = await trap.run(ctx);
    const slug = String(r.fenced.rows.find((x) => x.table === "funnels")!.id);
    const [s] = await ctx.db.select().from(streams).where(eq(streams.funnelSlug, slug));
    const streamId = s!.id;
    const before = await ctx.db.select().from(slotVersions).where(eq(slotVersions.streamId, streamId));
    const open = before.find((v) => v.validTo === null)!;
    const swapped = await swapSlot(ctx.db, { streamId, slotNo: 1, targetPath: "/", at: new Date(open.validFrom.getTime() + 1000) });
    expect(swapped).toMatchObject({ closedId: open.id, version: 3 });
    const after = await ctx.db.select().from(slotVersions).where(eq(slotVersions.streamId, streamId));
    for (const v of before) expect(after.find((x) => x.id === v.id)!.landerId).toBe(v.landerId);
    await expect(swapSlot(ctx.db, { streamId, slotNo: 2, landerId: open.landerId, at: new Date() })).rejects.toThrow(/no open version/);
    await expect(swapSlot(ctx.db, { streamId, slotNo: 1, at: new Date() })).rejects.toThrow(/exactly one/);
  });
});
