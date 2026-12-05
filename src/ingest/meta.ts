import { z } from "zod";
import type { Db } from "@/db/client";
import { insightsSnapshots } from "@/db/schema";
import { parseDecimal } from "@/domain/money";
import type { Origin } from "@/http/deps";

/**
 * The canonical purchase action type, chosen here and nowhere else. Meta returns the same website
 * purchases under three action types: `purchase`, `omni_purchase` (what Ads Manager's Purchases column
 * shows) and `offsite_conversion.fb_pixel_purchase` (pixel-only legacy name). Summing them triples the
 * count, so every reader takes this one.
 */
export const CANONICAL_PURCHASE = "omni_purchase";
/** The aliases a pull also carries for the same conversions. Kept for the Rentgen annotation only. */
export const PURCHASE_ALIASES = ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"] as const;

/** The windows we request (`action_attribution_windows`); "value" is the account's default setting. */
export const WINDOWS = ["7d_click", "1d_view"] as const;

const Count = z.string().regex(/^\d+$/);
const ActionStat = z.object({
  action_type: z.string(),
  value: z.string(),
  "7d_click": z.string().optional(),
  "1d_view": z.string().optional(),
});
export type ActionStat = z.infer<typeof ActionStat>;

/** One ad-level, one-day Insights row (`level=ad&time_increment=1`) as the Graph API sends it. */
export const MetaInsightsRow = z.object({
  account_id: z.string().regex(/^\d+$/),
  account_currency: z.string().length(3),
  campaign_id: z.string().regex(/^\d+$/),
  campaign_name: z.string(),
  adset_id: z.string().regex(/^\d+$/),
  adset_name: z.string(),
  ad_id: z.string().regex(/^\d+$/),
  ad_name: z.string(),
  date_start: z.iso.date(),
  date_stop: z.iso.date(),
  spend: z.string(),
  impressions: Count,
  clicks: Count,
  inline_link_clicks: Count.optional(),
  actions: z.array(ActionStat).optional(),
  action_values: z.array(ActionStat).optional(),
});
export type MetaInsightsRow = z.infer<typeof MetaInsightsRow>;

export const InsightsPage = z.object({
  data: z.array(MetaInsightsRow),
  paging: z.object({ cursors: z.object({ before: z.string(), after: z.string() }).optional(), next: z.string().optional(), previous: z.string().optional() }).optional(),
});
export type InsightsPage = z.infer<typeof InsightsPage>;

export interface PurchaseStat {
  /** The account's default window ("value"). */
  total: number;
  click7d: number;
  view1d: number;
}

/** A wire row in integer units: spend and values in minor units through parseDecimal. */
export interface MetaDay {
  adId: string;
  adName: string;
  adsetId: string;
  campaignId: string;
  campaignName: string;
  accountId: string;
  currency: string;
  date: string;
  spendMinor: number;
  impressions: number;
  clicks: number;
  inlineLinkClicks: number;
  landingPageViews: number;
  purchases: PurchaseStat;
  purchaseValueMinor: PurchaseStat;
}

const count = (s: string | undefined) => (s === undefined ? 0 : Number(Count.parse(s)));
const find = (xs: ActionStat[] | undefined, type: string) => xs?.find((a) => a.action_type === type);

function stat(a: ActionStat | undefined, num: (s: string | undefined) => number): PurchaseStat {
  return { total: num(a?.value), click7d: num(a?.["7d_click"]), view1d: num(a?.["1d_view"]) };
}

export function normalizeRow(r: MetaInsightsRow): MetaDay {
  const money = (s: string | undefined) => (s === undefined ? 0 : parseDecimal(s));
  return {
    adId: r.ad_id,
    adName: r.ad_name,
    adsetId: r.adset_id,
    campaignId: r.campaign_id,
    campaignName: r.campaign_name,
    accountId: r.account_id,
    currency: r.account_currency,
    date: r.date_start,
    spendMinor: parseDecimal(r.spend),
    impressions: count(r.impressions),
    clicks: count(r.clicks),
    inlineLinkClicks: count(r.inline_link_clicks),
    landingPageViews: count(find(r.actions, "landing_page_view")?.value),
    purchases: stat(find(r.actions, CANONICAL_PURCHASE), count),
    purchaseValueMinor: stat(find(r.action_values, CANONICAL_PURCHASE), money),
  };
}

export interface GraphRequest {
  method: "GET";
  path: string;
  params: Record<string, string>;
}

/**
 * Append every row of one pulled page to insights_snapshots, exactly as returned, with the request
 * that produced it. Never updates: a later pull of the same ad-day is a new row (restatement stays visible).
 */
export async function appendSnapshots(
  db: Db,
  page: unknown,
  meta: { request: GraphRequest; fetchedAt: Date; origin: Origin; simRunId?: string | null },
): Promise<number> {
  const parsed = InsightsPage.parse(page);
  if (!parsed.data.length) return 0;
  const raw = (page as { data: unknown[] }).data;
  await db.insert(insightsSnapshots).values(
    parsed.data.map((r, i) => ({
      level: "ad",
      objectId: r.ad_id,
      date: r.date_start,
      fetchedAt: meta.fetchedAt,
      request: meta.request,
      payload: raw[i] as object,
      origin: meta.origin,
      simRunId: meta.simRunId ?? null,
    })),
  );
  return parsed.data.length;
}
