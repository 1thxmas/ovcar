import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { clicks, orders } from "@/db/schema";
import { createDispatcher } from "@/http/router";
import { Browser, PROFILES } from "@/traps/browser";
import { adDestination } from "@/tracking/urls";
import { SHOP, synthDeps, testDb } from "./helpers";

describe("walking skeleton", () => {
  it("ad URL → /go → lander → checkout → mock payment → order attributed to the ad", async () => {
    const db = await testDb();
    const { deps, clock } = synthDeps(db, "skeleton-1");
    const browser = new Browser(PROFILES["chrome-desktop"], clock, createDispatcher(deps));
    const dest = adDestination(SHOP, "de-jf")
      .replace("{{campaign.id}}", "c1")
      .replace("{{adset.id}}", "as1")
      .replace("{{ad.id}}", "ad42")
      .replace("{{ad.name}}", encodeURIComponent("DE: JF - TSL - ALL - S001 - H01 - AB - V1"))
      .replace("{{placement}}", "feed");
    const { res, url } = await browser.navigate(`${dest}&fbclid=IwAR0abc`);
    expect(res.status).toBe(200);
    expect(url).toContain("/de/gelenk-fit?sub1=c1&sub2=as1&sub3=ad42");
    expect(url).toContain("fbclid=IwAR0abc");
    const html = await res.text();
    const href = /data-checkout href="([^"]+)"/.exec(html)?.[1]?.replace(/&#38;/g, "&");
    expect(href).toBeTruthy();
    const co = new URL(href!);
    expect(co.origin).toBe("http://checkout.test");
    const order = await browser.request(`${co.origin}/api/checkout`, {
      method: "POST",
      body: { m: co.searchParams.get("m"), p: co.searchParams.get("p"), pk: co.searchParams.get("pk"), ovc: co.searchParams.get("ovc"), key: "skeleton-order-1" },
    });
    const body = (await order.json()) as { orderId: string; attribution: { level: string; reason: string; clickId: string } };
    expect(body.attribution).toMatchObject({ level: "ad", reason: "click_token" });
    const [click] = await db.select().from(clicks).where(eq(clicks.id, body.attribution.clickId));
    expect(click).toMatchObject({ sub3: "ad42", fbclid: "IwAR0abc", captureAt: "go", origin: "synthetic" });
    expect(click?.fbc).toBe(`fb.1.${click!.ts.getTime()}.IwAR0abc`);
    const [o] = await db.select().from(orders).where(eq(orders.id, body.orderId));
    expect(o).toMatchObject({ marketCode: "DE", status: "paid", subtotalMinor: 3490, totalMinor: 3980 });
  });
});
