import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { clicks, orders } from "@/db/schema";
import { SEED_EPOCH } from "@/seed/world";
import { trapCtx } from "../../tests/helpers";
import { AD } from "./kit";
import { trap } from "./t2";

describe("trap 2: UTMs without a click ID", () => {
  it("by hand attributes to a channel and fails the lint; fenced attributes to the ad with fbc fb.1.{ms}.{fbclid}", async () => {
    const ctx = await trapCtx(2);
    const r = await trap.run(ctx);

    expect(r.byHand).toMatchObject({
      outcome: "attributed_channel",
      asExpected: true,
      facts: { lintPassed: false, attributionLevel: "channel", channel: "facebook", adId: null, fbc: null },
    });
    expect(String(r.byHand.facts.lintReason)).toMatch(/skips \/go/);
    const handOrder = r.byHand.rows.find((x) => x.table === "orders");
    const [ho] = await ctx.db.select().from(orders).where(eq(orders.id, handOrder!.id));
    expect(ho).toMatchObject({ attributionLevel: "channel", origin: "synthetic" });

    expect(r.fenced).toMatchObject({ outcome: "attributed_ad", asExpected: true, facts: { lintPassed: true, attributionLevel: "ad", adId: AD.ad, clickCapturedAt: "go" } });
    const orderRow = r.fenced.rows.find((x) => x.table === "orders");
    const [o] = await ctx.db.select().from(orders).where(eq(orders.id, orderRow!.id));
    const [c] = await ctx.db.select().from(clicks).where(eq(clicks.id, o!.attributedClickId!));
    expect(c!.fbc).toMatch(/^fb\.1\.\d{13}\.IwAR[0-9a-f]+$/);
    expect(c!.fbc).toBe(`fb.1.${SEED_EPOCH.getTime()}.${c!.fbclid}`);
    expect(c!.id).toBe(r.fenced.facts.ourClickId);
  });
});
