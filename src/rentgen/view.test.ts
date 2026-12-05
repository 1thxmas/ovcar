import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { insightsSnapshots } from "@/db/schema";
import { sourceMarket } from "@/ingest/vocab";
import { CANONICAL_PURCHASE, PURCHASE_ALIASES } from "@/ingest/meta";
import { loadSimConfig } from "@/sim/simulate";
import { loadMarketConfigs } from "@/markets/config";
import { testDb } from "../../tests/helpers";
import { rentgenAd, rentgenOverview, splitGap, VALUE_TOLERANCE_BP } from "./view";

const prefixOf = (code: string) => loadMarketConfigs().find((m) => m.code === code)!.pathPrefix.slice(1);

describe("Rentgen", () => {
  it("seed pulled every account several times a day, appended", async () => {
    const db = await testDb();
    const rows = await db
      .select({ account: sql<string>`${insightsSnapshots.payload}->>'account_id'`, pulls: sql<number>`count(distinct ${insightsSnapshots.fetchedAt})::int`, n: sql<number>`count(*)::int` })
      .from(insightsSnapshots)
      .where(eq(insightsSnapshots.origin, "seed"))
      .groupBy(sql`1`);
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.pulls).toBe(10);
    const [dup] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(insightsSnapshots)
      .where(eq(insightsSnapshots.origin, "seed"))
      .groupBy(insightsSnapshots.objectId, insightsSnapshots.date)
      .having(sql`count(*) > 1`)
      .limit(1);
    expect(dup?.n).toBeGreaterThan(1); // the same ad-day, pulled more than once
  });

  it("flags the configured campaign's reported value and not the source market's", async () => {
    const db = await testDb();
    const cfg = loadSimConfig().reportedValueMismatch;
    const flagged = (await rentgenOverview(db, prefixOf(cfg.market)))!;
    expect(flagged.account.marketCode).toBe(cfg.market);
    const c = flagged.campaigns.find((x) => x.campaignId === cfg.campaignId)!;
    expect(c.mismatch).toBe(true);
    expect(Math.abs(c.ratioBp! - cfg.reportedValueBp)).toBeLessThan(10);
    expect(c.matched.days).toBeGreaterThan(3);
    const clean = (await rentgenOverview(db, prefixOf(sourceMarket().code)))!;
    for (const x of clean.campaigns) {
      expect(x.mismatch).toBe(false);
      expect(Math.abs(x.ratioBp! - 10_000)).toBeLessThanOrEqual(VALUE_TOLERANCE_BP);
    }
  });

  it("splits the purchase gap into parts that sum to the gap", async () => {
    const db = await testDb();
    const v = (await rentgenOverview(db, null))!;
    const g = v.store;
    expect(g.platformPurchases).toBe(v.marketer.total.purchases);
    expect(g.gap).toBe(g.platformPurchases - g.storeOrders);
    expect(g.viewThrough + g.evidenceWithoutClickId + g.unobservable).toBe(g.gap);
    expect(g.viewThrough).toBe(v.ads.reduce((s, a) => s + a.purchases.view1d, 0));
    expect(g.viewThrough).toBeGreaterThan(0);
    expect(g.evidenceWithoutClickId).toBeGreaterThan(0);
    expect(splitGap(10, 12, 3, 1)).toEqual({ platformPurchases: 10, storeOrders: 12, gap: -2, viewThrough: 3, evidenceWithoutClickId: 1, unobservable: -6 });
  });

  it("raw view: three aliases on the wire, one counted; restatement, clicks and maturity per day", async () => {
    const db = await testDb();
    const v = (await rentgenOverview(db, null))!;
    expect(v.canonicalPurchaseAction).toBe(CANONICAL_PURCHASE);
    expect(v.pulls).toHaveLength(10);
    expect(v.pulls[0]!.request.path).toMatch(/^\/v\d+\.\d+\/act_\d+\/insights$/);
    const buyer = v.ads.find((a) => a.purchases.total > 2)!;
    const d = (await rentgenAd(db, buyer.adId))!;
    const day = d.days.find((x) => x.purchases.total > 0)!;
    expect(day.aliases.map((a) => a.actionType).sort()).toEqual([...PURCHASE_ALIASES].sort());
    expect(day.aliases.filter((a) => a.counted)).toHaveLength(1);
    expect(d.days.reduce((s, x) => s + x.purchases.total, 0)).toBe(buyer.purchases.total);
    expect(d.days.some((x) => x.restatedMinor !== 0)).toBe(true);
    expect(d.days.some((x) => x.pulls.length > 1)).toBe(true);
    expect(d.days.at(-1)!.maturity.mature).toBe(false);
    expect(d.days[0]!.maturity.mature).toBe(true);
    for (const x of d.days) expect(x.clicks.landingPageViews).toBeLessThanOrEqual(x.clicks.inlineLinkClicks);
    expect(d.ad.nameTokens.ok).toBe(true);
    const dashed = v.ads.find((a) => !a.nameTokens.ok)!; // the seeded en dash
    expect(dashed.nameTokens.ok === false && dashed.nameTokens.reason).toContain("U+2013");
    // the marketer view rounds what the raw view keeps exact
    const m = v.marketer.rows.find((r) => r.adId === buyer.adId)!;
    expect(m.spend).toBe(Math.round(buyer.spendMinor / 100));
    expect(m.linkClicks).toBe(buyer.clicks.inlineLinkClicks);
  });
});
