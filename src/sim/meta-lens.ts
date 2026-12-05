import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adInstances, adNameHistory, clicks, events, orders } from "@/db/schema";
import { DAY, HOUR } from "@/domain/clock";
import { purchaseValue } from "@/domain/order-value";
import { Prng } from "@/domain/prng";
import { PURCHASE_ALIASES, type ActionStat, type MetaInsightsRow } from "@/ingest/meta";
import { accountDayOf, accountDayRange, addDays } from "@/ingest/timezone";
import { loadMarketConfigs, type MarketConfig } from "@/markets/config";
import { loadSimConfig } from "./simulate";
import { decimalString } from "./world";

/**
 * The Meta lens: the seeded world as Meta's Insights API would report it at a given pull time.
 * Pure over a LensWorld read from the store tables plus the causal truth events. Everything random
 * is a seeded PRNG keyed by (ad, day) or by order, so every pull agrees with every other pull.
 *
 * What it models, and no more:
 *  - Meta counts clicks we never see land (inline_link_clicks > our recorded clicks), "clicks" adds
 *    non-link clicks, landing_page_view needs the pixel to fire (< our recorded clicks).
 *  - Spend accrues through the day and is restated for 36 hours after the day closes.
 *  - Purchases land on the impression (click) day, appear only once the order happened, and are
 *    matched 7d_click or 1d_view by seeded odds that depend on how the store saw the order.
 *  - One configured campaign reports purchase value at reportedValueBp of the store's purchaseValue().
 */
export interface LensAccount {
  accountId: string;
  marketCode: string;
  currency: string;
  timezone: string;
}
export interface LensAd {
  adId: string;
  adsetId: string;
  adsetName: string;
  campaignId: string;
  campaignName: string;
  createdTime: Date;
  /** Names in order of first sight; a rename appends. */
  names: { from: Date; name: string }[];
}
export interface LensOrder {
  orderId: string;
  ts: Date;
  valueMinor: number;
  truthAdId: string;
  truthClickTs: Date;
  storeReason: string;
}
export interface LensWorld {
  account: LensAccount;
  /** First account day of the simulated window. */
  since: string;
  ads: LensAd[];
  /** Clicks the store recorded with an ad id (sub3), per ad. */
  clicks: { adId: string; ts: Date }[];
  orders: LensOrder[];
  /** Campaign id → reported value in basis points of the store value (absent = 10000). */
  valueBp: Record<string, number>;
}

/** The ad account id for a market: a string derived from the market's dataset id (never arithmetic). */
export const adAccountIdFor = (m: Pick<MarketConfig, "metaDatasetId">) => `8${m.metaDatasetId.slice(1)}`;

function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
const prngFor = (key: string) => new Prng(hashSeed(key));
const scale = (n: number, bp: number) => Math.round((n * bp) / 10_000);

/** How Meta matched one order, fixed per order so every pull agrees. */
export function metaMatch(o: LensOrder): { window: "7d_click" | "1d_view" | null; delayMs: number } {
  const p = prngFor(`match|${o.orderId}`);
  const delayMs = p.int(5, 180) * 60_000; // pixel/CAPI processing before the purchase shows in Insights
  const pClick = o.storeReason === "click_token" ? 0.93 : o.storeReason === "visitor_cookie" ? 0.9 : 0.72;
  const sinceClick = o.ts.getTime() - o.truthClickTs.getTime();
  if (p.next() < pClick && sinceClick <= 7 * DAY) return { window: "7d_click", delayMs };
  if (sinceClick <= DAY && p.chance(0.6)) return { window: "1d_view", delayMs };
  return { window: null, delayMs };
}

const nameOn = (ad: LensAd, before: Date) => [...ad.names].reverse().find((n) => n.from < before)?.name ?? ad.names[0]?.name ?? "";

function actionStat(type: string, click7d: number, view1d: number, fmt: (n: number) => string): ActionStat {
  const a: ActionStat = { action_type: type, value: fmt(click7d + view1d) };
  if (click7d) a["7d_click"] = fmt(click7d);
  if (view1d) a["1d_view"] = fmt(view1d);
  return a;
}

/** Insights rows (level=ad, time_increment=1) for account days [since, until] as Meta reports them at `fetchedAt`. */
export function metaRows(w: LensWorld, fetchedAt: Date, since: string, until: string): MetaInsightsRow[] {
  const tz = w.account.timezone;
  const F = fetchedAt.getTime();
  const clicksOf = new Map<string, number[]>();
  for (const c of w.clicks) if (c.ts.getTime() <= F) clicksOf.set(c.adId, [...(clicksOf.get(c.adId) ?? []), c.ts.getTime()]);
  const buys = new Map<string, { click7d: number; view1d: number; v7: number; v1: number }>();
  for (const o of w.orders) {
    const m = metaMatch(o);
    if (!m.window || o.ts.getTime() + m.delayMs > F) continue;
    const ad = w.ads.find((a) => a.adId === o.truthAdId);
    if (!ad) continue;
    const key = `${o.truthAdId}|${accountDayOf(o.truthClickTs, tz)}`;
    const b = buys.get(key) ?? { click7d: 0, view1d: 0, v7: 0, v1: 0 };
    const value = scale(o.valueMinor, w.valueBp[ad.campaignId] ?? 10_000);
    if (m.window === "7d_click") {
      b.click7d++;
      b.v7 += value;
    } else {
      b.view1d++;
      b.v1 += value;
    }
    buys.set(key, b);
  }

  const rows: MetaInsightsRow[] = [];
  for (let day = since; day <= until; day = addDays(day, 1)) {
    const { from, to } = accountDayRange(day, tz);
    if (from.getTime() > F) break;
    for (const ad of w.ads) {
      if (ad.createdTime.getTime() >= to.getTime()) continue;
      const recorded = (clicksOf.get(ad.adId) ?? []).filter((t) => t >= from.getTime() && t < to.getTime()).length;
      const b = buys.get(`${ad.adId}|${day}`);
      if (!recorded && !b) continue; // Insights returns no row for a day without delivery
      const p = prngFor(`day|${ad.adId}|${day}`);
      const inline = Math.max(1, scale(recorded, p.int(10_500, 12_500)));
      const all = scale(inline, p.int(14_000, 19_000));
      const lpv = scale(recorded, p.int(7_800, 9_200));
      const impressions = inline * p.int(60, 110);
      const base = inline * p.int(55, 115);
      const restateBp = p.int(50, 400);
      const spend = F < to.getTime() + 36 * HOUR ? scale(base, 10_000 + restateBp) : base;
      const actions: ActionStat[] = [{ action_type: "link_click", value: String(inline) }];
      if (lpv) actions.push({ action_type: "landing_page_view", value: String(lpv) });
      const values: ActionStat[] = [];
      if (b) {
        // The same conversions under all three names, as the API returns them.
        for (const t of PURCHASE_ALIASES) actions.push(actionStat(t, b.click7d, b.view1d, String));
        for (const t of PURCHASE_ALIASES) values.push(actionStat(t, b.v7, b.v1, decimalString));
      }
      rows.push({
        account_id: w.account.accountId,
        account_currency: w.account.currency,
        campaign_id: ad.campaignId,
        campaign_name: ad.campaignName,
        adset_id: ad.adsetId,
        adset_name: ad.adsetName,
        ad_id: ad.adId,
        ad_name: nameOn(ad, to),
        date_start: day,
        date_stop: day,
        spend: decimalString(spend),
        impressions: String(impressions),
        clicks: String(all),
        inline_link_clicks: String(inline),
        actions,
        ...(values.length ? { action_values: values } : {}),
      });
    }
  }
  return rows;
}

/** The configured value-mismatch campaign's market, and every other seeded market, as lens accounts. */
export function lensAccounts(cfgs = loadMarketConfigs()): (LensAccount & { market: MarketConfig })[] {
  return cfgs
    .filter((m) => m.seededLive)
    .map((m) => ({ accountId: adAccountIdFor(m), marketCode: m.code, currency: m.currency, timezone: m.accountTimezone, market: m }));
}

/** Read one account's lens world from the seed rows: ads, their recorded clicks, orders with their true cause. */
export async function loadLensWorld(db: Db, account: LensAccount, at: Date): Promise<LensWorld | null> {
  const cfg = loadSimConfig();
  const ads = await db
    .select()
    .from(adInstances)
    .where(and(eq(adInstances.origin, "seed"), eq(adInstances.marketCode, account.marketCode)))
    .orderBy(asc(adInstances.adId));
  if (!ads.length) return null;
  const ids = ads.map((a) => a.adId);
  const hist = await db.select().from(adNameHistory).where(inArray(adNameHistory.adId, ids)).orderBy(asc(adNameHistory.seenAt));
  const recorded = await db
    .select({ adId: clicks.sub3, ts: clicks.ts })
    .from(clicks)
    .where(and(eq(clicks.origin, "seed"), isNotNull(clicks.sub3), inArray(clicks.sub3, ids)));
  const truth = await db
    .select({ p: events.payload })
    .from(events)
    .where(and(eq(events.origin, "seed"), eq(events.type, "truth"), sql`${events.payload}->>'kind' = 'order_cause'`, inArray(sql`${events.payload}->>'truthAdId'`, ids)));
  const causes = truth.map((t) => t.p as { orderId: string; truthAdId: string; truthClickId: string; storeReason: string });
  const orderRows = causes.length ? await db.select().from(orders).where(inArray(orders.id, causes.map((c) => c.orderId))) : [];
  const clickTs = causes.length
    ? new Map((await db.select({ id: clicks.id, ts: clicks.ts }).from(clicks).where(inArray(clicks.id, causes.map((c) => c.truthClickId)))).map((c) => [c.id, c.ts]))
    : new Map<string, Date>();
  const byId = new Map(orderRows.map((o) => [o.id, o]));
  const firstCreated = Math.min(...ads.map((a) => a.createdTime.getTime()));
  const windowStart = Math.max(firstCreated, at.getTime() - cfg.days * DAY);
  return {
    account,
    since: accountDayOf(new Date(windowStart), account.timezone),
    ads: ads.map((a) => {
      const breed = (a.parsed as { breed?: string } | null)?.breed ?? "unparsed";
      const names = hist.filter((h) => h.adId === a.adId).map((h) => ({ from: h.seenAt, name: h.name }));
      return {
        adId: a.adId,
        adsetId: a.adsetId,
        adsetName: `JF ${breed}`,
        campaignId: a.campaignId,
        campaignName: a.campaignId === cfg.reportedValueMismatch.campaignId ? `${cfg.campaignName} (${account.marketCode})` : cfg.campaignName,
        createdTime: a.createdTime,
        names: names.length ? names : [{ from: a.createdTime, name: a.name }],
      };
    }),
    clicks: recorded.map((r) => ({ adId: r.adId!, ts: r.ts })),
    orders: causes.flatMap((c) => {
      const o = byId.get(c.orderId);
      const t = clickTs.get(c.truthClickId);
      return o && t ? [{ orderId: o.id, ts: o.createdAt, valueMinor: purchaseValue(o), truthAdId: c.truthAdId, truthClickTs: t, storeReason: c.storeReason }] : [];
    }),
    valueBp: { [cfg.reportedValueMismatch.campaignId]: cfg.reportedValueMismatch.reportedValueBp },
  };
}
