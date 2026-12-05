import { and, asc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { clicks, insightsSnapshots, orders } from "@/db/schema";
import { parseAdName, type ParseResult } from "@/domain/adname";
import { purchaseValue } from "@/domain/order-value";
import { env } from "@/env";
import { CANONICAL_PURCHASE, MetaInsightsRow, normalizeRow, PURCHASE_ALIASES, type GraphRequest, type MetaDay, type PurchaseStat } from "@/ingest/meta";
import { accountDayOf, accountDayRange, joinByAccountDay } from "@/ingest/timezone";
import { loadVocabulary, sourceMarket } from "@/ingest/vocab";
import { lensAccounts } from "@/sim/meta-lens";

/**
 * Rentgen: the same Insights rows in two views. The marketer view is what Ads Manager would show.
 * The raw view is the exact request and JSON with what it hides: restated spend, three click counts
 * next to ours, the attribution windows, maturity, value against the store's, the parsed name.
 * The store column splits the purchase gap using only what a store can observe. Seed rows only.
 */
export interface RentgenAccount {
  id: string;
  marketCode: string;
  /** Path prefix without the slash: the `m` query value. */
  m: string;
  currency: string;
  timezone: string;
}

export interface MarketerRow {
  adId: string | null;
  adName: string;
  /** Whole currency units, rounded. */
  spend: number;
  linkClicks: number;
  purchases: number;
  /** Reported value over spend, two decimals; null without spend. */
  roas: number | null;
}

export interface ClickCounts {
  /** All clicks Meta counts (likes, profile, expand, link). */
  clicks: number;
  inlineLinkClicks: number;
  landingPageViews: number;
  /** Clicks the store recorded with this ad's id. */
  recorded: number;
}

export interface AdRaw {
  adId: string;
  adName: string;
  /** Every name the rows carried, oldest first (a rename shows two). */
  names: string[];
  campaignId: string;
  adsetId: string;
  nameTokens: ParseResult;
  spendMinor: number;
  /** Sum over days of (latest spend − first spend reported after the day closed). */
  restatedMinor: number;
  clicks: ClickCounts;
  purchases: PurchaseStat;
  purchaseValueMinor: PurchaseStat;
  storeOrders: number;
  storeValueMinor: number;
  /** Days younger than the 7-day click window at the last pull: their purchases can still grow. */
  immatureDays: number;
}

export interface CampaignValue {
  campaignId: string;
  campaignName: string;
  currency: string;
  spendMinor: number;
  reportedPurchases: number;
  reportedValueMinor: number;
  /** Reported value over spend. */
  reportedRoas: number | null;
  /** Orders the store attributes at ad level to this campaign's ads, and their purchaseValue(). */
  storeOrders: number;
  storeValueMinor: number;
  storeRoas: number | null;
  /**
   * Ad-days where Meta's purchase count equals the store's order count (same ad, same account day):
   * almost surely the same orders, so their values must agree. Only these are compared.
   */
  matched: { days: number; purchases: number; reportedValueMinor: number; storeValueMinor: number };
  /** Reported over store value on the matched ad-days, in basis points (10000 = agree). */
  ratioBp: number | null;
  /** True when the ratio is off by more than VALUE_TOLERANCE_BP. */
  mismatch: boolean;
}

export interface StoreGap {
  /** Purchases Meta reports (canonical action, account default window). */
  platformPurchases: number;
  /** Orders the store attributes at ad level to this account's ads. */
  storeOrders: number;
  gap: number;
  /** Meta's own 1d_view count: the store can read it in the response, never verify it. */
  viewThrough: number;
  /** Store orders with Meta evidence (utm or referrer) but no click id, so no ad. */
  evidenceWithoutClickId: number;
  /** gap − viewThrough − evidenceWithoutClickId: in-app handoffs, other devices, modelled conversions. A store cannot see which. */
  unobservable: number;
}

export interface PullInfo {
  fetchedAt: string;
  rows: number;
  request: GraphRequest;
}

export interface RentgenOverview {
  accounts: RentgenAccount[];
  account: RentgenAccount;
  graphVersion: string;
  canonicalPurchaseAction: string;
  window: { since: string; until: string };
  pulls: PullInfo[];
  marketer: { rows: MarketerRow[]; total: MarketerRow };
  ads: AdRaw[];
  campaigns: CampaignValue[];
  store: StoreGap;
}

export interface RawDay {
  /** Account day. */
  date: string;
  /** The UTC range that day covers: store rows join on this, never on their UTC date. */
  storeRange: { from: string; to: string };
  /** Every pull of this day, oldest first. */
  pulls: { fetchedAt: string; spend: string; purchases: number }[];
  spend: string;
  restatedMinor: number;
  clicks: ClickCounts;
  purchases: PurchaseStat;
  purchaseValueMinor: PurchaseStat;
  /** The purchase action types the row carried; only the canonical one is counted. */
  aliases: { actionType: string; value: string; counted: boolean }[];
  maturity: { ageDays: number; mature: boolean };
  storeOrders: number;
  storeValueMinor: number;
  /** The latest row exactly as returned. */
  payload: unknown;
}

export interface RentgenAdDetail {
  account: RentgenAccount;
  graphVersion: string;
  canonicalPurchaseAction: string;
  /** The request of the latest pull that returned this ad. */
  request: GraphRequest;
  ad: AdRaw;
  days: RawDay[];
}

/** Matched ad-days' reported value may sit this far from the store's value per order before it is flagged. */
export const VALUE_TOLERANCE_BP = 300;
const META_SOURCES = ["facebook", "fb", "instagram", "ig", "meta"];
const META_HOSTS = /(^|\.)(facebook|instagram)\.com$/;
const MATURE_DAYS = 7;

const ratio = (num: number, den: number) => (den ? Math.round((num * 100) / den) / 100 : null);
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

export function rentgenAccounts(): RentgenAccount[] {
  return lensAccounts().map((a) => ({ id: a.accountId, marketCode: a.marketCode, m: a.market.pathPrefix.slice(1), currency: a.currency, timezone: a.timezone }));
}

interface Snap {
  fetchedAt: Date;
  request: GraphRequest;
  payload: unknown;
  day: MetaDay;
}

async function loadSnaps(db: Db, accountId: string, adId?: string): Promise<Snap[]> {
  const rows = await db
    .select({ fetchedAt: insightsSnapshots.fetchedAt, request: insightsSnapshots.request, payload: insightsSnapshots.payload })
    .from(insightsSnapshots)
    .where(and(eq(insightsSnapshots.origin, "seed"), eq(insightsSnapshots.level, "ad"), sql`${insightsSnapshots.payload}->>'account_id' = ${accountId}`, adId ? eq(insightsSnapshots.objectId, adId) : undefined))
    .orderBy(asc(insightsSnapshots.fetchedAt), asc(insightsSnapshots.id));
  return rows.map((r) => ({ fetchedAt: r.fetchedAt, request: r.request as GraphRequest, payload: r.payload, day: normalizeRow(MetaInsightsRow.parse(r.payload)) }));
}

/** Per (ad, day): every snapshot, oldest first. */
function byAdDay(snaps: Snap[]): Map<string, Map<string, Snap[]>> {
  const out = new Map<string, Map<string, Snap[]>>();
  for (const s of snaps) {
    const ad = out.get(s.day.adId) ?? new Map<string, Snap[]>();
    ad.set(s.day.date, [...(ad.get(s.day.date) ?? []), s]);
    out.set(s.day.adId, ad);
  }
  return out;
}

/** Restatement of one day: latest spend minus the first spend pulled after the day closed (0 if never pulled closed twice). */
function restated(list: Snap[], tz: string): number {
  const closeAt = accountDayRange(list[0]!.day.date, tz).to.getTime();
  const closed = list.filter((s) => s.fetchedAt.getTime() >= closeAt);
  return closed.length ? closed[closed.length - 1]!.day.spendMinor - closed[0]!.day.spendMinor : 0;
}

export interface StoreOrder {
  orderId: string;
  adId: string;
  campaignId: string | null;
  clickTs: Date;
  createdAt: Date;
  valueMinor: number;
}

/** Store orders per account day of their click: the impression-day convention Meta reports in (action_report_time=impression). */
export function storeByDay(rows: StoreOrder[], tz: string): Map<string, { orders: number; valueMinor: number }> {
  const out = new Map<string, { orders: number; valueMinor: number }>();
  for (const [day, list] of joinByAccountDay(rows, (r) => r.clickTs, tz)) out.set(day, { orders: list.length, valueMinor: list.reduce((s, r) => s + r.valueMinor, 0) });
  return out;
}

async function loadStore(db: Db, account: RentgenAccount, adIds: string[], range: { from: Date; to: Date }) {
  const attributed: StoreOrder[] = adIds.length
    ? (
        await db
          .select({ o: orders, adId: clicks.sub3, campaignId: clicks.sub1, clickTs: clicks.ts })
          .from(orders)
          .innerJoin(clicks, eq(clicks.id, orders.attributedClickId))
          .where(and(eq(orders.origin, "seed"), eq(orders.attributionLevel, "ad"), inArray(clicks.sub3, adIds), gte(orders.createdAt, range.from), lte(orders.createdAt, range.to)))
      ).map((r) => ({ orderId: r.o.id, adId: r.adId!, campaignId: r.campaignId, clickTs: r.clickTs, createdAt: r.o.createdAt, valueMinor: purchaseValue(r.o) }))
    : [];
  const channel = await db
    .select({ utm: clicks.utmSource, ref: clicks.referrerHost })
    .from(orders)
    .innerJoin(clicks, eq(clicks.id, orders.attributedClickId))
    .where(and(eq(orders.origin, "seed"), eq(orders.marketCode, account.marketCode), eq(orders.attributionLevel, "channel"), gte(orders.createdAt, range.from), lte(orders.createdAt, range.to)));
  const evidence = channel.filter((c) => META_SOURCES.includes((c.utm ?? "").toLowerCase()) || META_HOSTS.test(c.ref ?? "")).length;
  const recorded = adIds.length
    ? await db
        .select({ adId: clicks.sub3, ts: clicks.ts })
        .from(clicks)
        .where(and(eq(clicks.origin, "seed"), isNotNull(clicks.sub3), inArray(clicks.sub3, adIds), gte(clicks.ts, range.from), lte(clicks.ts, range.to)))
    : [];
  return { attributed, evidence, recorded: recorded.map((r) => ({ adId: r.adId!, ts: r.ts })) };
}

function sumStat(xs: PurchaseStat[]): PurchaseStat {
  return xs.reduce((a, b) => ({ total: a.total + b.total, click7d: a.click7d + b.click7d, view1d: a.view1d + b.view1d }), { total: 0, click7d: 0, view1d: 0 });
}

function buildAds(account: RentgenAccount, grouped: Map<string, Map<string, Snap[]>>, store: Awaited<ReturnType<typeof loadStore>>, lastDay: string) {
  const vocab = loadVocabulary();
  const recordedBy = new Map<string, Map<string, number>>();
  for (const c of store.recorded) {
    const m = recordedBy.get(c.adId) ?? new Map<string, number>();
    const d = accountDayOf(c.ts, account.timezone);
    m.set(d, (m.get(d) ?? 0) + 1);
    recordedBy.set(c.adId, m);
  }
  const ads: { raw: AdRaw; days: RawDay[] }[] = [];
  for (const [adId, days] of grouped) {
    const storeDays = storeByDay(store.attributed.filter((o) => o.adId === adId), account.timezone);
    const raw: RawDay[] = [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => {
        const last = list[list.length - 1]!;
        const r = accountDayRange(date, account.timezone);
        const actions = (last.payload as { actions?: { action_type: string; value: string }[] }).actions ?? [];
        const age = dayDiff(lastDay, date);
        const s = storeDays.get(date) ?? { orders: 0, valueMinor: 0 };
        return {
          date,
          storeRange: { from: r.from.toISOString(), to: r.to.toISOString() },
          pulls: list.map((p) => ({ fetchedAt: p.fetchedAt.toISOString(), spend: (p.payload as { spend: string }).spend, purchases: p.day.purchases.total })),
          spend: (last.payload as { spend: string }).spend,
          restatedMinor: restated(list, account.timezone),
          clicks: { clicks: last.day.clicks, inlineLinkClicks: last.day.inlineLinkClicks, landingPageViews: last.day.landingPageViews, recorded: recordedBy.get(adId)?.get(date) ?? 0 },
          purchases: last.day.purchases,
          purchaseValueMinor: last.day.purchaseValueMinor,
          aliases: actions.filter((a) => (PURCHASE_ALIASES as readonly string[]).includes(a.action_type)).map((a) => ({ actionType: a.action_type, value: a.value, counted: a.action_type === CANONICAL_PURCHASE })),
          maturity: { ageDays: age, mature: age >= MATURE_DAYS },
          storeOrders: s.orders,
          storeValueMinor: s.valueMinor,
          payload: last.payload,
        };
      });
    const latest = raw.map((d) => days.get(d.date)!.at(-1)!.day);
    const names = [...new Set([...days.values()].flat().sort((a, b) => a.day.date.localeCompare(b.day.date)).map((s) => s.day.adName))];
    const lastRow = latest[latest.length - 1]!;
    ads.push({
      days: raw,
      raw: {
        adId,
        adName: lastRow.adName,
        names,
        campaignId: lastRow.campaignId,
        adsetId: lastRow.adsetId,
        nameTokens: parseAdName(lastRow.adName, vocab),
        spendMinor: latest.reduce((s, d) => s + d.spendMinor, 0),
        restatedMinor: raw.reduce((s, d) => s + d.restatedMinor, 0),
        clicks: {
          clicks: latest.reduce((s, d) => s + d.clicks, 0),
          inlineLinkClicks: latest.reduce((s, d) => s + d.inlineLinkClicks, 0),
          landingPageViews: latest.reduce((s, d) => s + d.landingPageViews, 0),
          recorded: [...(recordedBy.get(adId)?.values() ?? [])].reduce((s, n) => s + n, 0),
        },
        purchases: sumStat(latest.map((d) => d.purchases)),
        purchaseValueMinor: sumStat(latest.map((d) => d.purchaseValueMinor)),
        storeOrders: store.attributed.filter((o) => o.adId === adId).length,
        storeValueMinor: store.attributed.filter((o) => o.adId === adId).reduce((s, o) => s + o.valueMinor, 0),
        immatureDays: raw.filter((d) => !d.maturity.mature).length,
      },
    });
  }
  return ads.sort((a, b) => b.raw.spendMinor - a.raw.spendMinor || a.raw.adId.localeCompare(b.raw.adId));
}

/** Flag a campaign whose reported value disagrees with the store's on ad-days where both count the same purchases. */
export function valueCheck(c: Omit<CampaignValue, "reportedRoas" | "storeRoas" | "ratioBp" | "mismatch">): CampaignValue {
  const ratioBp = c.matched.storeValueMinor ? Math.round((c.matched.reportedValueMinor * 10_000) / c.matched.storeValueMinor) : null;
  return {
    ...c,
    reportedRoas: ratio(c.reportedValueMinor, c.spendMinor),
    storeRoas: ratio(c.storeValueMinor, c.spendMinor),
    ratioBp,
    mismatch: ratioBp !== null && Math.abs(ratioBp - 10_000) > VALUE_TOLERANCE_BP,
  };
}

/** The store's split of the purchase gap. The parts always sum to the gap; the remainder is named, not explained. */
export function splitGap(platformPurchases: number, storeOrders: number, viewThrough: number, evidenceWithoutClickId: number): StoreGap {
  const gap = platformPurchases - storeOrders;
  return { platformPurchases, storeOrders, gap, viewThrough, evidenceWithoutClickId, unobservable: gap - viewThrough - evidenceWithoutClickId };
}

async function assemble(db: Db, account: RentgenAccount, adId?: string) {
  const [b] = await db
    .select({ since: sql<string | null>`min(${insightsSnapshots.date})`, lastFetch: sql<string | null>`max(${insightsSnapshots.fetchedAt})` })
    .from(insightsSnapshots)
    .where(and(eq(insightsSnapshots.origin, "seed"), sql`${insightsSnapshots.payload}->>'account_id' = ${account.id}`));
  if (!b?.since || !b.lastFetch) return null;
  const snaps = await loadSnaps(db, account.id, adId);
  if (!snaps.length) return null;
  const lastFetch = new Date(b.lastFetch);
  const until = accountDayOf(lastFetch, account.timezone);
  const range = { from: accountDayRange(b.since, account.timezone).from, to: lastFetch };
  const grouped = byAdDay(snaps);
  const store = await loadStore(db, account, [...grouped.keys()], range);
  return { snaps, store, since: b.since, until, ads: buildAds(account, grouped, store, until) };
}

export async function rentgenOverview(db: Db, m?: string | null): Promise<RentgenOverview | null> {
  const accounts = rentgenAccounts();
  const account = accounts.find((a) => a.m === m) ?? accounts.find((a) => a.marketCode === sourceMarket().code);
  if (!account) return null;
  const a = await assemble(db, account);
  if (!a) return null;
  const pulls = new Map<string, PullInfo>();
  for (const s of a.snaps) {
    const k = s.fetchedAt.toISOString();
    const p = pulls.get(k) ?? { fetchedAt: k, rows: 0, request: { ...s.request, params: Object.fromEntries(Object.entries(s.request.params).filter(([k2]) => k2 !== "after")) } };
    p.rows++;
    pulls.set(k, p);
  }
  const marketerOf = (adId: string | null, adName: string, spendMinor: number, linkClicks: number, purchases: number, valueMinor: number): MarketerRow => ({
    adId,
    adName,
    spend: Math.round(spendMinor / 100),
    linkClicks,
    purchases,
    roas: ratio(valueMinor, spendMinor),
  });
  const rows = a.ads.map(({ raw }) => marketerOf(raw.adId, raw.adName, raw.spendMinor, raw.clicks.inlineLinkClicks, raw.purchases.total, raw.purchaseValueMinor.total));
  const sum = (f: (r: AdRaw) => number) => a.ads.reduce((s, x) => s + f(x.raw), 0);
  const total = marketerOf(null, "", sum((r) => r.spendMinor), sum((r) => r.clicks.inlineLinkClicks), sum((r) => r.purchases.total), sum((r) => r.purchaseValueMinor.total));

  const campaigns = new Map<string, AdRaw[]>();
  for (const { raw } of a.ads) campaigns.set(raw.campaignId, [...(campaigns.get(raw.campaignId) ?? []), raw]);
  const matchedOf = (campaignId: string) => {
    const days = a.ads.filter((x) => x.raw.campaignId === campaignId).flatMap((x) => x.days.filter((d) => d.purchases.total > 0 && d.purchases.total === d.storeOrders));
    return {
      days: days.length,
      purchases: days.reduce((s, d) => s + d.storeOrders, 0),
      reportedValueMinor: days.reduce((s, d) => s + d.purchaseValueMinor.total, 0),
      storeValueMinor: days.reduce((s, d) => s + d.storeValueMinor, 0),
    };
  };
  const campaignName = (id: string) => a.snaps.find((s) => s.day.campaignId === id)?.day.campaignName ?? id;
  const store = splitGap(
    sum((r) => r.purchases.total),
    a.store.attributed.length,
    sum((r) => r.purchases.view1d),
    a.store.evidence,
  );
  return {
    accounts,
    account,
    graphVersion: env().META_GRAPH_VERSION,
    canonicalPurchaseAction: CANONICAL_PURCHASE,
    window: { since: a.since, until: a.until },
    pulls: [...pulls.values()],
    marketer: { rows, total },
    ads: a.ads.map((x) => x.raw),
    campaigns: [...campaigns.entries()].map(([id, list]) =>
      valueCheck({
        campaignId: id,
        campaignName: campaignName(id),
        currency: account.currency,
        spendMinor: list.reduce((s, r) => s + r.spendMinor, 0),
        reportedPurchases: list.reduce((s, r) => s + r.purchases.total, 0),
        reportedValueMinor: list.reduce((s, r) => s + r.purchaseValueMinor.total, 0),
        storeOrders: list.reduce((s, r) => s + r.storeOrders, 0),
        storeValueMinor: list.reduce((s, r) => s + r.storeValueMinor, 0),
        matched: matchedOf(id),
      }),
    ),
    store,
  };
}

export async function rentgenAd(db: Db, adId: string): Promise<RentgenAdDetail | null> {
  const [hit] = await db
    .select({ accountId: sql<string>`${insightsSnapshots.payload}->>'account_id'` })
    .from(insightsSnapshots)
    .where(and(eq(insightsSnapshots.origin, "seed"), eq(insightsSnapshots.objectId, adId)))
    .limit(1);
  const account = rentgenAccounts().find((x) => x.id === hit?.accountId);
  if (!account) return null;
  const a = await assemble(db, account, adId);
  const ad = a?.ads[0];
  if (!a || !ad) return null;
  return {
    account,
    graphVersion: env().META_GRAPH_VERSION,
    canonicalPurchaseAction: CANONICAL_PURCHASE,
    request: a.snaps[a.snaps.length - 1]!.request,
    ad: ad.raw,
    days: ad.days,
  };
}
