import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { clicks, orders } from "@/db/schema";
import { trapCtx } from "../../tests/helpers";
import { AD } from "./kit";
import { trap } from "./t1";

describe("trap 1: cross-domain in an in-app browser", () => {
  it("by hand the order has no ad; fenced it carries the original click at ad level", async () => {
    const ctx = await trapCtx(1);
    const r = await trap.run(ctx);
    expect(r.profile).toBe("ig-inapp-ios");

    expect(r.byHand).toMatchObject({ outcome: "unattributed", asExpected: true, facts: { clickIdOnOrder: false, attributionLevel: "none" } });
    const handOrder = r.byHand.rows.find((x) => x.table === "orders");
    const [ho] = await ctx.db.select().from(orders).where(eq(orders.id, handOrder!.id));
    expect(ho).toMatchObject({ attributedClickId: null, attributionLevel: "none", origin: "synthetic", simRunId: ctx.simRunId });
    expect(r.byHand.rows.some((x) => x.table === "clicks")).toBe(false);

    expect(r.fenced).toMatchObject({ outcome: "attributed_ad", asExpected: true, facts: { attributionLevel: "ad", checkoutHost: "checkout.pfotik.example" } });
    const orderRow = r.fenced.rows.find((x) => x.table === "orders");
    const [o] = await ctx.db.select().from(orders).where(eq(orders.id, orderRow!.id));
    const [goClick] = await ctx.db.select().from(clicks).where(eq(clicks.id, o!.attributedClickId!));
    // The original click: the one /go recorded on the ad tap, before the handoff dropped every cookie.
    expect(goClick).toMatchObject({ captureAt: "go", sub3: AD.ad, origin: "synthetic", simRunId: ctx.simRunId, uaFamily: "instagram-inapp" });
    expect(r.fenced.rows.filter((x) => x.table === "clicks").map((x) => x.id)).toEqual([goClick!.id]);
    expect(r.fenced.timeline.some((e) => e.label.includes("hands the checkout to Safari"))).toBe(true);
  });
});
