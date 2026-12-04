import { describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { adInstances, adNameHistory, clicks, events, flags, orders, slotVersions } from "@/db/schema";
import { attribute } from "@/attribution/attribute";
import { VirtualClock } from "@/domain/clock";
import { sourceMarket } from "@/ingest/vocab";
import { SEED_EPOCH } from "@/seed/world";
import { testDb, SECRET, SHOP, CHECKOUT } from "../../tests/helpers";
import { breedStats } from "./breed-stats";
import { loadWorldInput, simulate } from "./simulate";
import { buildWorld, simRunIdFor, type World } from "./world";

const SEED = 20261130; // the seed src/seed/run.ts uses
const summary = (w: World) => ({
  ads: w.ads.length,
  clicks: w.clicks.length,
  orders: w.orders.length,
  visitors: w.visitors.length,
  insights: w.insights.length,
  totalMinor: w.orders.reduce((s, o) => s + o.totalMinor, 0),
  adLevel: w.orders.filter((o) => o.attributionLevel === "ad").length,
});

async function dbSummary(runId: string) {
  const db = await testDb();
  const own = (t: typeof clicks | typeof orders) => and(eq(t.origin, "seed"), eq(t.simRunId, runId));
  const [c] = await db.select({ n: sql<number>`count(*)::int` }).from(clicks).where(own(clicks));
  const [o] = await db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(total_minor),0)::int` }).from(orders).where(own(orders));
  const [a] = await db.select({ n: sql<number>`count(*)::int` }).from(adInstances).where(eq(adInstances.simRunId, runId));
  return { clicks: c!.n, orders: o!.n, totalMinor: o!.total, ads: a!.n };
}

describe("simulator", () => {
  it("is deterministic: same seed, same rows and sums; another seed differs", async () => {
    const db = await testDb();
    const input = await loadWorldInput(db, { at: SEED_EPOCH, seed: SEED });
    expect(input.breeds).toHaveLength(25);
    const a = summary(buildWorld(input));
    expect(summary(buildWorld(input))).toEqual(a);
    expect(summary(buildWorld({ ...input, seed: SEED + 1 }))).not.toEqual(a);
    expect(a.clicks).toBeGreaterThan(2000);
    expect(a.orders).toBeGreaterThan(50);
  });

  it("writes the world it built, and a rerun writes the same counts and sums", async () => {
    const db = await testDb();
    const runId = simRunIdFor(SEED);
    const w = summary(buildWorld(await loadWorldInput(db, { at: SEED_EPOCH, seed: SEED })));
    const first = await dbSummary(runId);
    expect(first).toEqual({ clicks: w.clicks, orders: w.orders, totalMinor: w.totalMinor, ads: w.ads });
    await simulate(db, { at: SEED_EPOCH, seed: SEED });
    expect(await dbSummary(runId)).toEqual(first);
  });

  it("seeds the defects: en dash, renamed live ad, ACTIVE with zero spend, swapped slot, CH value marker", async () => {
    const db = await testDb();
    const runId = simRunIdFor(SEED);
    const raised = await db.select().from(flags).where(and(eq(flags.origin, "seed"), eq(flags.simRunId, runId)));
    expect(raised.map((f) => f.kind).sort()).toEqual(["not_spending", "renamed_live_ad", "wont_parse"]);
    const wont = raised.find((f) => f.kind === "wont_parse")!;
    expect(wont.detail).toMatchObject({ reason: expect.stringContaining("U+2013"), suggestion: expect.stringMatching(/^\w\w: JF - TSL - /) });
    const renamed = raised.find((f) => f.kind === "renamed_live_ad")!;
    const hist = await db.select().from(adNameHistory).where(eq(adNameHistory.adId, renamed.subject));
    expect(hist.map((h) => h.name)).toHaveLength(2);
    expect(raised.find((f) => f.kind === "not_spending")!.detail).toMatchObject({ likelyCause: expect.stringContaining("never delivered") });
    const swapped = await db.select().from(slotVersions).where(eq(slotVersions.version, 2));
    expect(swapped).toHaveLength(1);
    const [v1] = await db.select().from(slotVersions).where(and(eq(slotVersions.streamId, swapped[0]!.streamId), eq(slotVersions.version, 1)));
    expect(v1!.landerId).not.toBe(swapped[0]!.landerId);
    expect(v1!.validTo?.getTime()).toBe(swapped[0]!.validFrom.getTime());
    expect(v1!.validFrom.getTime()).toBeLessThan(swapped[0]!.validFrom.getTime());
    const marker = await db.select().from(events).where(and(eq(events.type, "truth"), sql`${events.payload}->>'kind' = 'reported_value_mismatch'`));
    expect(marker).toHaveLength(1);
  });

  it("attributes orders exactly as src/attribution would, and keeps the true cause beside it", async () => {
    const db = await testDb();
    const runId = simRunIdFor(SEED);
    const rows = await db.select().from(orders).where(and(eq(orders.origin, "seed"), eq(orders.simRunId, runId)));
    const truth = await db.select().from(events).where(and(eq(events.type, "truth"), eq(events.simRunId, runId), sql`${events.payload}->>'kind' = 'order_cause'`));
    expect(truth).toHaveLength(rows.length);
    const truthOf = new Map(truth.map((t) => [(t.payload as { orderId: string }).orderId, t.payload as { truthClickId: string; truthAdId: string }]));
    const allClicks = await db.select({ visitorId: clicks.visitorId, ts: clicks.ts }).from(clicks).where(eq(clicks.simRunId, runId));
    const lastClickAt = new Map<string, number>();
    for (const c of allClicks) lastClickAt.set(c.visitorId, Math.max(lastClickAt.get(c.visitorId) ?? 0, c.ts.getTime()));
    let replayed = 0;
    for (const o of rows) {
      const t = truthOf.get(o.id)!;
      // attribute() reads the table as of now; a visitor who clicked again after buying can't be replayed.
      if (o.attributionReason === "visitor_cookie" && (lastClickAt.get(o.visitorId!) ?? 0) > o.createdAt.getTime()) continue;
      replayed++;
      const deps = { db, clock: new VirtualClock(o.createdAt), secret: SECRET, shopOrigin: SHOP, checkoutOrigin: CHECKOUT, origin: "seed" as const };
      const a = await attribute(deps, { tokenClickId: o.attributionReason === "click_token" ? t.truthClickId : null, visitorId: o.visitorId });
      expect({ clickId: a.clickId, reason: a.reason, level: a.level }).toEqual({ clickId: o.attributedClickId, reason: o.attributionReason, level: o.attributionLevel });
    }
    expect(replayed).toBeGreaterThan(rows.length * 0.9);
    // The store lens loses some: unattributed orders and orders credited to an ad other than the true one.
    expect(rows.filter((o) => o.attributionReason === "none").length).toBeGreaterThan(0);
  });

  it("breedStats: per breed clicks, orders, revenue from seed rows, sorted by revenue", async () => {
    const db = await testDb();
    const m = sourceMarket();
    const stats = await breedStats(db, m.code, "JF");
    expect(stats.length).toBe(25);
    for (let i = 1; i < stats.length; i++) expect(stats[i - 1]!.revenueMinor).toBeGreaterThanOrEqual(stats[i]!.revenueMinor);
    for (const s of stats) {
      expect(Number.isInteger(s.revenueMinor)).toBe(true);
      expect(s.conversionRate).toBeCloseTo(s.clicks ? s.orders / s.clicks : 0);
    }
    const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(clicks).where(and(eq(clicks.origin, "seed"), sql`${clicks.landerId} IS NOT NULL`));
    expect(stats.reduce((s, x) => s + x.clicks, 0)).toBeLessThanOrEqual(n);
  });
});
