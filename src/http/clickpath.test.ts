import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { clicks, orders } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { createDispatcher } from "@/http/router";
import { CLICK_TOKEN_PARAM, rawQuery, VISITOR_COOKIE } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { Browser, PROFILES } from "@/traps/browser";
import { checkoutHref, genericFunnel } from "@/traps/kit";
import { SECRET, SHOP, synthDeps, testDb } from "../../tests/helpers";

async function setup(run: string) {
  const db = await testDb();
  const { deps, clock } = synthDeps(db, `clickpath-${run}-${crypto.randomUUID()}`);
  const f = await genericFunnel(db, clock.now());
  const dispatch = createDispatcher(deps);
  const browser = new Browser(PROFILES["chrome-desktop"], clock, dispatch);
  const clickOf = async (url: string) => {
    const id = verify(SECRET, "click", new URL(url).searchParams.get(CLICK_TOKEN_PARAM));
    const [c] = await db.select().from(clicks).where(eq(clicks.id, id ?? "00000000-0000-4000-8000-000000000000"));
    return c ?? null;
  };
  const order = async (href: string, key: string) => {
    const u = new URL(href);
    const res = await browser.request(`${u.origin}/api/checkout`, {
      method: "POST",
      body: { m: u.searchParams.get("m"), p: u.searchParams.get("p"), pk: u.searchParams.get("pk"), ovc: u.searchParams.get(CLICK_TOKEN_PARAM), key: `${key}-${deps.simRunId}`.slice(0, 80) },
    });
    return (await res.json()) as { orderId: string; attribution: { clickId: string | null; reason: string; level: string } };
  };
  return { db, deps, clock, f, dispatch, browser, clickOf, order };
}

describe("click path", () => {
  it("/go mints our click ID without a platform ID, sets an HttpOnly cookie and keeps the query byte for byte", async () => {
    const { f, dispatch, clickOf } = await setup("go");
    const q = "?utm_source=x&k=%2f+%2F&k=&flag&e=%u00E9&d=%C3%A9&ovc=stale";
    const res = await dispatch(new Request(`${SHOP}/go/${f.funnelSlug}${q}`));
    expect(res.status).toBe(302);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(new RegExp(`^${VISITOR_COOKIE}=`));
    expect(cookie).toContain("HttpOnly");
    const loc = res.headers.get("location")!;
    expect(new URL(loc).pathname).toBe(f.landerPath);
    const token = new URL(loc).searchParams.get(CLICK_TOKEN_PARAM);
    expect(rawQuery(loc)).toBe(`?utm_source=x&k=%2f+%2F&k=&flag&e=%u00E9&d=%C3%A9&${CLICK_TOKEN_PARAM}=${token}`);
    expect(await clickOf(loc)).toMatchObject({ captureAt: "go", fbclid: null, gclid: null, utmSource: "x", funnelSlug: f.funnelSlug });
  });

  it("a lander hit directly captures like /go and puts its token in every checkout link", async () => {
    const { f, browser, clickOf } = await setup("lander");
    const { res } = await browser.navigate(`${SHOP}${f.landerPath}?gclid=Cj0abc&sub3=777`);
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    const href = checkoutHref(await res.text())!;
    expect(await clickOf(href)).toMatchObject({ captureAt: "lander", gclid: "Cj0abc", sub3: "777", funnelSlug: null });
  });

  it("treats a macro the platform never filled as no value", async () => {
    const { f, dispatch, clickOf } = await setup("macro");
    const res = await dispatch(new Request(`${SHOP}/go/${f.funnelSlug}?sub1={{campaign.id}}&sub3=%7B%7Bad.id%7D%7D&fbclid=IwARm`));
    expect(await clickOf(res.headers.get("location")!)).toMatchObject({ sub1: null, sub3: null, fbclid: "IwARm" });
  });

  it("checkout resolves the signed token from the URL across origins", async () => {
    const { f, browser, order } = await setup("token");
    const { res } = await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=ad1&fbclid=IwARt`);
    const href = checkoutHref(await res.text())!;
    expect(new URL(href).origin).not.toBe(SHOP);
    expect((await order(href, "token")).attribution).toMatchObject({ level: "ad", reason: "click_token" });
  });

  it("a double submit with the same key pays once", async () => {
    const { f, browser, order, db } = await setup("double");
    const { res } = await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=ad1`);
    const href = checkoutHref(await res.text())!;
    const [a, b] = await Promise.all([order(href, "double"), order(href, "double")]);
    expect(a.orderId).toBe(b.orderId);
    const rows = await db.select().from(orders).where(eq(orders.id, a.orderId));
    expect(rows).toHaveLength(1);
  });

  it("a return visit straight to the lander still finds the visitor's paid click when checkout is cross-origin", async () => {
    const { f, browser, clock, order } = await setup("return");
    const { res: first } = await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=ad2&fbclid=IwARr`);
    const firstClick = verify(SECRET, "click", new URL(checkoutHref(await first.text())!).searchParams.get(CLICK_TOKEN_PARAM));
    clock.advance(2 * DAY);
    const { res } = await browser.navigate(`${SHOP}${f.landerPath}`);
    const o = await order(checkoutHref(await res.text())!, "return");
    expect(o.attribution).toEqual({ clickId: firstClick, level: "ad", reason: "click_token" });
  });

  it("an old tab's checkout link loses to a newer paid click by the same visitor (code review SL3 #5)", async () => {
    const { f, browser, clock, order, db } = await setup("oldtab");
    const { res: first } = await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=adA&fbclid=IwARa`);
    const oldHref = checkoutHref(await first.text())!;
    clock.advance(2 * DAY);
    await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=adB&fbclid=IwARb`);
    clock.advance(DAY);
    const o = await order(oldHref, "oldtab");
    const [c] = await db.select().from(clicks).where(eq(clicks.id, o.attribution.clickId!));
    expect(c).toMatchObject({ sub3: "adB" });
    expect(o.attribution).toMatchObject({ level: "ad", reason: "visitor_cookie" });
  });

  it("is last paid click inside 7 days: the later paid click wins, nothing after 7 days", async () => {
    const { f, browser, clock, order, db } = await setup("window");
    await browser.navigate(`${SHOP}/go/${f.funnelSlug}?sub3=old&fbclid=IwAR1`);
    clock.advance(DAY);
    const { res } = await browser.navigate(`${SHOP}/go/${f.funnelSlug}?ttclid=tt2`);
    const href = checkoutHref(await res.text())!;
    const later = await order(href, "later");
    const [c] = await db.select().from(clicks).where(eq(clicks.id, later.attribution.clickId!));
    expect(c).toMatchObject({ ttclid: "tt2", sub3: null });
    expect(later.attribution.level).toBe("channel");

    // Back a day later, straight to the lander: the vault still finds the TikTok click as the last paid one.
    clock.advance(DAY);
    const { res: back } = await browser.navigate(`${SHOP}${f.landerPath}`);
    expect((await order(checkoutHref(await back.text())!, "back")).attribution).toMatchObject({ clickId: c!.id, level: "channel" });

    clock.advance(6 * DAY + 1000);
    const { res: late } = await browser.navigate(`${SHOP}${f.landerPath}`);
    const o = await order(checkoutHref(await late.text())!, "late");
    expect(o.attribution).toEqual({ clickId: null, level: "none", reason: "none" });
    const [row] = await db.select().from(orders).where(eq(orders.id, o.orderId));
    expect(row!.origin).toBe("synthetic");
  });
});
