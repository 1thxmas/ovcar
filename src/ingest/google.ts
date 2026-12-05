import { z } from "zod";
import { minorDigits, parseDecimal, type Currency } from "@/domain/money";
import type { MetaDay, PurchaseStat } from "./meta";

/**
 * Google Ads report parser (stretch S5). Pure: takes a `googleAds:searchStream` REST response and maps
 * each ad-day row to the same `MetaDay` shape the Meta ingest produces, so one reader handles both.
 * Not wired into the ingest jobs or the UI.
 *
 * Google-shaped details handled here:
 * - int64 fields arrive as strings, doubles as JSON numbers, and proto3 omits zero-valued fields.
 * - Cost is in micros (`cost_micros`), converted to minor units through `parseDecimal`, never floats.
 * - `conversions` is a double (data-driven attribution gives fractions); the count is rounded half-up.
 * - `segments.date` is the customer's day in `customer.time_zone`, like Meta's account day.
 *
 * Window mapping (not a like-for-like with Meta): `click7d` holds Google's click-through conversions,
 * whose window is set per conversion action (default 30 days, not 7). `view1d` holds
 * `view_through_conversions` (Google's default view window is 1 day); Google reports no value for them.
 */

const Int64 = z.string().regex(/^\d+$/);
const Id = z.string().regex(/^\d+$/);
const Day = z.iso.date();

export const GoogleAdRow = z.object({
  customer: z.object({ id: Id, currencyCode: z.string().length(3), timeZone: z.string().min(1) }),
  campaign: z.object({ id: Id, name: z.string() }),
  adGroup: z.object({ id: Id, name: z.string().optional() }),
  adGroupAd: z.object({ ad: z.object({ id: Id, name: z.string().optional() }) }),
  segments: z.object({ date: Day }),
  metrics: z
    .object({
      costMicros: Int64.optional(),
      impressions: Int64.optional(),
      clicks: Int64.optional(),
      conversions: z.number().nonnegative().optional(),
      conversionsValue: z.number().nonnegative().optional(),
      viewThroughConversions: Int64.optional(),
    })
    .optional(),
});
export type GoogleAdRow = z.infer<typeof GoogleAdRow>;

const batch = <T extends z.ZodType>(row: T) =>
  z.object({ results: z.array(row).optional(), fieldMask: z.string().optional(), requestId: z.string().optional() });

/** A searchStream response is an array of batches; an empty result set is a batch without `results`. */
export const GoogleAdStream = z.array(batch(GoogleAdRow));

const count = (s: string | undefined) => (s === undefined ? 0 : Number(Int64.parse(s)));

/** A JSON double as an exact decimal string; exponent forms (1e-7) are rejected rather than guessed. */
function decimalOf(n: number): string {
  const s = String(n);
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`google: not a plain decimal: ${s}`);
  return s;
}

/** Integer micros string to integer minor units, half away from zero, via parseDecimal. */
export function microsToMinor(micros: string, currency: string): number {
  const digits = minorDigits(currency as Currency);
  if (digits === undefined) throw new Error(`google: unsupported currency ${currency}`);
  const m = Int64.parse(micros).padStart(7, "0");
  return parseDecimal(`${m.slice(0, -6)}.${m.slice(-6)}`, digits);
}

export function normalizeGoogleRow(r: GoogleAdRow): MetaDay {
  const m = r.metrics ?? {};
  const currency = r.customer.currencyCode;
  const digits = minorDigits(currency as Currency);
  if (digits === undefined) throw new Error(`google: unsupported currency ${currency}`);
  const clicks = count(m.clicks);
  const conv = m.conversions === undefined ? 0 : parseDecimal(decimalOf(m.conversions), 0);
  const value = m.conversionsValue === undefined ? 0 : parseDecimal(decimalOf(m.conversionsValue), digits);
  const view = count(m.viewThroughConversions);
  const purchases: PurchaseStat = { total: conv, click7d: conv, view1d: view };
  const purchaseValueMinor: PurchaseStat = { total: value, click7d: value, view1d: 0 };
  return {
    adId: r.adGroupAd.ad.id,
    adName: r.adGroupAd.ad.name ?? "",
    adsetId: r.adGroup.id,
    campaignId: r.campaign.id,
    campaignName: r.campaign.name,
    accountId: r.customer.id,
    currency,
    date: r.segments.date,
    spendMinor: m.costMicros === undefined ? 0 : microsToMinor(m.costMicros, currency),
    impressions: count(m.impressions),
    clicks,
    inlineLinkClicks: clicks, // every Search click goes to the final URL
    landingPageViews: 0, // Google has no landing_page_view equivalent
    purchases,
    purchaseValueMinor,
  };
}

/** Parse a whole searchStream response (all batches) into MetaDay rows. */
export function parseGoogleAdReport(stream: unknown): MetaDay[] {
  return GoogleAdStream.parse(stream).flatMap((b) => (b.results ?? []).map(normalizeGoogleRow));
}

/* ---------------------------------------------------------------- click ids */

export type GoogleClickIdKind = "gclid" | "gbraid" | "wbraid";
export interface GoogleClickId {
  kind: GoogleClickIdKind;
  value: string;
}

/** Google's ids are URL-safe base64-ish tokens; anything else is a mangled or injected value. */
const CLICK_ID = /^[A-Za-z0-9_-]{6,200}$/;

/**
 * The one Google click id to keep for a click. A landing can carry gclid, gbraid and wbraid together,
 * but a conversion upload accepts exactly one, so precedence is gclid > gbraid > wbraid. Empty or
 * malformed values are ignored, never forwarded.
 */
export function googleClickId(c: { gclid?: string | null; gbraid?: string | null; wbraid?: string | null }): GoogleClickId | null {
  for (const kind of ["gclid", "gbraid", "wbraid"] as const) {
    const v = c[kind]?.trim();
    if (v && CLICK_ID.test(v)) return { kind, value: v };
  }
  return null;
}

export const GoogleClickRow = z.object({
  clickView: z.object({ gclid: z.string().min(1), adGroupAd: z.string().regex(/^customers\/\d+\/adGroupAds\/\d+~\d+$/) }),
  campaign: z.object({ id: Id }),
  adGroup: z.object({ id: Id }),
  segments: z.object({ date: Day }),
});
export const GoogleClickStream = z.array(batch(GoogleClickRow));

export interface GoogleClickAd {
  adId: string;
  adsetId: string;
  campaignId: string;
  date: string;
}

/** gclid -> the ad it was a click on, from a click_view report. */
export function parseClickView(stream: unknown): Map<string, GoogleClickAd> {
  const out = new Map<string, GoogleClickAd>();
  for (const b of GoogleClickStream.parse(stream)) {
    for (const r of b.results ?? []) {
      const [, adGroupId, adId] = /~?(\d+)~(\d+)$/.exec(r.clickView.adGroupAd.split("/").at(-1)!)!;
      if (!adId || adGroupId !== r.adGroup.id) throw new Error(`google: click ${r.clickView.gclid} ad group mismatch`);
      out.set(r.clickView.gclid, { adId, adsetId: r.adGroup.id, campaignId: r.campaign.id, date: r.segments.date });
    }
  }
  return out;
}

export type GoogleClickMatch =
  | { level: "ad"; id: GoogleClickId; ad: GoogleClickAd }
  /** gbraid/wbraid: privacy-aggregated iOS ids; click_view never lists them, so no ad-level join. */
  | { level: "aggregate"; id: GoogleClickId }
  /** A gclid the click_view report does not contain (other account, other day, or forged). */
  | { level: "unmatched"; id: GoogleClickId }
  | { level: "none" };

/** Resolve a captured click against a click_view index. */
export function matchGoogleClick(
  c: { gclid?: string | null; gbraid?: string | null; wbraid?: string | null },
  index: Map<string, GoogleClickAd>,
): GoogleClickMatch {
  const id = googleClickId(c);
  if (!id) return { level: "none" };
  if (id.kind !== "gclid") return { level: "aggregate", id };
  const ad = index.get(id.value);
  return ad ? { level: "ad", id, ad } : { level: "unmatched", id };
}
