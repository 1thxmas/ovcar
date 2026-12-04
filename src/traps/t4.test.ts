import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { clicks, orders } from "@/db/schema";
import { SEED_EPOCH } from "@/seed/world";
import { rawQuery } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { trapCtx } from "../../tests/helpers";
import { HAND_LANDER_PATH, handRoutes, payAtHandCheckout, runHandLanderScript } from "./handworld";
import { AD, Arm, checkoutHref, fillMacros, genericFunnel } from "./kit";
import { RETURN_AFTER_MS, trap } from "./t4";
import { TRAP_SHOP } from "./types";

describe("trap 4: purchase three days later on Safari", () => {
  it("by hand the script cookie is gone at +3 days; fenced the order is attributed to the ad at +3 days", async () => {
    const ctx = await trapCtx(4);
    const r = await trap.run(ctx);

    expect(r.byHand).toMatchObject({ outcome: "unattributed", asExpected: true, facts: { cookieAliveAtPurchase: false, attributionLevel: "none", sameOriginCheckout: true } });

    expect(r.fenced).toMatchObject({
      outcome: "attributed_ad",
      asExpected: true,
      facts: { cookieAliveAtPurchase: true, attributionLevel: "ad", attributionReason: "visitor_cookie", attributedClickCapturedAt: "go", attributedClickAgeHours: 72 },
    });
    const orderRow = r.fenced.rows.find((x) => x.table === "orders");
    const [o] = await ctx.db.select().from(orders).where(eq(orders.id, orderRow!.id));
    expect(o!.createdAt.getTime()).toBe(SEED_EPOCH.getTime() + RETURN_AFTER_MS);
    const [c] = await ctx.db.select().from(clicks).where(and(eq(clicks.id, o!.attributedClickId!), eq(clicks.simRunId, ctx.simRunId)));
    expect(c).toMatchObject({ captureAt: "go", sub3: AD.ad, uaFamily: "safari" });
    expect(c!.ts.getTime()).toBe(SEED_EPOCH.getTime());
  });

  it("the by-hand world is not rigged: bought the same day, its script cookie does attribute", async () => {
    const ctx = await trapCtx(4);
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const arm = new Arm("by_hand", ctx, { checkoutOrigin: TRAP_SHOP, routes: handRoutes(f) });
    const b = arm.browser("safari-itp");
    const { res, url } = await b.navigate(fillMacros(`${TRAP_SHOP}${HAND_LANDER_PATH}${rawQuery(adDestination(TRAP_SHOP, f.funnelSlug))}`, f, { key: "fbclid", value: "IwARsameday" }));
    runHandLanderScript(arm, b, url);
    arm.advance(23 * 3_600_000, "come back 23 hours later");
    const o = await payAtHandCheckout(arm, b, checkoutHref(await res.text())!, `sameday-${ctx.simRunId}`.slice(0, 80));
    expect(o.attribution.level).toBe("ad");
  });
});
