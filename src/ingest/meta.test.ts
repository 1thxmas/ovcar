import { describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { insightsSnapshots } from "@/db/schema";
import { DAY, HOUR, VirtualClock } from "@/domain/clock";
import { storeByDay } from "@/rentgen/view";
import { lensAccounts, loadLensWorld } from "@/sim/meta-lens";
import { SEED_EPOCH } from "@/seed/world";
import { inProcess } from "@/vendors/fetcher";
import { insightsRequest, pullInsights } from "@/vendors/meta/graph";
import { mockGraph } from "@/vendors/meta/mock-graph";
import { sourceMarket } from "./vocab";
import { appendSnapshots, CANONICAL_PURCHASE, InsightsPage, MetaInsightsRow, normalizeRow, PURCHASE_ALIASES } from "./meta";
import { accountDayOf, accountDayRange } from "./timezone";
import { testDb } from "../../tests/helpers";

const V = "v26.0";
async function sourceWorld() {
  const db = await testDb();
  const acct = lensAccounts().find((a) => a.marketCode === sourceMarket().code)!;
  const w = (await loadLensWorld(db, acct, SEED_EPOCH))!;
  return { db, w };
}
const graphAt = (w: NonNullable<Awaited<ReturnType<typeof sourceWorld>>["w"]>, t: Date) => inProcess(mockGraph(async (id) => (id === w.account.accountId ? w : null), new VirtualClock(t), V));

describe("Meta ingest", () => {
  it("counts the three purchase action types once: only the canonical one is read", () => {
    const row = MetaInsightsRow.parse({
      account_id: "1", account_currency: "EUR", campaign_id: "2", campaign_name: "c", adset_id: "3", adset_name: "s", ad_id: "4", ad_name: "n",
      date_start: "2026-11-20", date_stop: "2026-11-20", spend: "12.34", impressions: "100", clicks: "9", inline_link_clicks: "5",
      actions: [{ action_type: "link_click", value: "5" }, ...PURCHASE_ALIASES.map((t) => ({ action_type: t, value: "3", "7d_click": "2", "1d_view": "1" }))],
      action_values: PURCHASE_ALIASES.map((t) => ({ action_type: t, value: "99.90", "7d_click": "66.60", "1d_view": "33.30" })),
    });
    const d = normalizeRow(row);
    expect(PURCHASE_ALIASES).toContain(CANONICAL_PURCHASE);
    expect(d.purchases).toEqual({ total: 3, click7d: 2, view1d: 1 });
    expect(d.purchaseValueMinor).toEqual({ total: 9990, click7d: 6660, view1d: 3330 });
    expect(d.spendMinor).toBe(1234);
  });

  it("keeps snapshots append-only across two pulls with restated spend", async () => {
    const { db, w } = await sourceWorld();
    const run = `test-meta-${crypto.randomUUID()}`;
    const day = accountDayOf(new Date(SEED_EPOCH.getTime() - 3 * DAY), w.account.timezone);
    const close = accountDayRange(day, w.account.timezone).to.getTime();
    const pulls = [new Date(close + 2 * HOUR), new Date(close + 40 * HOUR)]; // still restating, then settled
    for (const t of pulls) {
      const pages = await pullInsights(graphAt(w, t), insightsRequest({ version: V, accountId: w.account.accountId, since: day, until: day }));
      for (const p of pages) await appendSnapshots(db, p.body, { request: p.request, fetchedAt: t, origin: "synthetic", simRunId: run });
    }
    const rows = await db.select().from(insightsSnapshots).where(eq(insightsSnapshots.simRunId, run)).orderBy(asc(insightsSnapshots.id));
    const byAd = new Map<string, typeof rows>();
    for (const r of rows) byAd.set(r.objectId, [...(byAd.get(r.objectId) ?? []), r]);
    expect(byAd.size).toBeGreaterThan(10);
    let restatedAds = 0;
    for (const list of byAd.values()) {
      expect(list).toHaveLength(2); // one row per pull, the first never touched
      expect(list.map((r) => r.fetchedAt.getTime())).toEqual(pulls.map((p) => p.getTime()));
      const [a, b] = list.map((r) => MetaInsightsRow.parse(r.payload).spend);
      if (a !== b) restatedAds++;
    }
    expect(restatedAds).toBeGreaterThan(byAd.size / 2);
    // A third pull appends; the earlier rows are byte-for-byte what they were.
    const before = rows.map((r) => JSON.stringify(r.payload));
    const t3 = new Date(close + 60 * HOUR);
    for (const p of await pullInsights(graphAt(w, t3), insightsRequest({ version: V, accountId: w.account.accountId, since: day, until: day })))
      await appendSnapshots(db, p.body, { request: p.request, fetchedAt: t3, origin: "synthetic", simRunId: run });
    const after = await db.select().from(insightsSnapshots).where(eq(insightsSnapshots.simRunId, run)).orderBy(asc(insightsSnapshots.id));
    expect(after).toHaveLength(rows.length * 1.5);
    expect(after.slice(0, rows.length).map((r) => JSON.stringify(r.payload))).toEqual(before);
    await db.delete(insightsSnapshots).where(eq(insightsSnapshots.simRunId, run));
  });

  it("follows cursors: small pages return the same rows as one page", async () => {
    const { w } = await sourceWorld();
    const f = graphAt(w, SEED_EPOCH);
    const req = { version: V, accountId: w.account.accountId, since: w.since, until: accountDayOf(SEED_EPOCH, w.account.timezone) };
    const one = await pullInsights(f, insightsRequest({ ...req, limit: 5000 }));
    const many = await pullInsights(f, insightsRequest({ ...req, limit: 97 }));
    expect(one).toHaveLength(1);
    expect(many.length).toBeGreaterThan(5);
    expect(many[1]!.request.params.after).toBeTruthy();
    expect(many.flatMap((p) => InsightsPage.parse(p.body).data)).toEqual(InsightsPage.parse(one[0]!.body).data);
  });

  it("answers another Graph version with a Graph error", async () => {
    const { w } = await sourceWorld();
    const res = await graphAt(w, SEED_EPOCH)(new Request(`https://graph.facebook.com/v19.0/act_${w.account.accountId}/insights`));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 2635, type: "OAuthException" } });
  });

  it("joins a store order to the account day, not to its UTC date", () => {
    const tz = "Europe/Berlin";
    const late = new Date("2026-11-20T23:30:00Z"); // 00:30 on the 21st in Berlin
    expect(late.toISOString().slice(0, 10)).toBe("2026-11-20");
    expect(accountDayOf(late, tz)).toBe("2026-11-21");
    expect(accountDayRange("2026-11-21", tz)).toEqual({ from: new Date("2026-11-20T23:00:00Z"), to: new Date("2026-11-21T23:00:00Z") });
    expect(accountDayRange("2026-03-29", tz).to.getTime() - accountDayRange("2026-03-29", tz).from.getTime()).toBe(23 * HOUR); // DST day
    const days = storeByDay(
      [
        { orderId: "a", adId: "1", campaignId: null, clickTs: late, createdAt: late, valueMinor: 3000 },
        { orderId: "b", adId: "1", campaignId: null, clickTs: new Date("2026-11-20T22:59:59Z"), createdAt: late, valueMinor: 1000 },
      ],
      tz,
    );
    expect(days.get("2026-11-21")).toEqual({ orders: 1, valueMinor: 3000 });
    expect(days.get("2026-11-20")).toEqual({ orders: 1, valueMinor: 1000 });
  });
});
