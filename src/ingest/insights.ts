import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { adInstances, adNameHistory, flags } from "@/db/schema";
import { parseAdName, type Vocabulary } from "@/domain/adname";
import { HOUR, type Clock } from "@/domain/clock";
import { parseDecimal } from "@/domain/money";
import type { Origin } from "@/http/deps";
import { lintName } from "./suggest";

/**
 * Minimal Insights ingest (ad level, one row per ad per day) in the Graph API wire format subset.
 * Spend arrives as a decimal string and goes through parseDecimal. The optional fields are the ones
 * a real pull can add with `fields=adset{effective_status,daily_budget},ad_review_feedback`.
 *
 * Seams for ship line 2, deliberately not built here:
 *  - the canonical purchase action type (purchase / omni_purchase / offsite_conversion.fb_pixel_purchase)
 *    is chosen in exactly one place next to this parser; `actions` is ignored until then;
 *  - account timezone → store time conversion before any join by day; date_start is kept as the
 *    account-local report day and only used here to order rows;
 *  - append-only insights_snapshots; this ingest keeps the instance and its name history only.
 */
export const InsightsRow = z.object({
  ad_id: z.string().regex(/^\d+$/),
  ad_name: z.string().min(1),
  adset_id: z.string().regex(/^\d+$/),
  campaign_id: z.string().regex(/^\d+$/),
  effective_status: z.string().min(1),
  /** Graph sends "2026-11-09T10:00:00+0000" (no colon in the offset). */
  created_time: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/)
    .transform((s) => new Date(s.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")))
    .refine((d) => !Number.isNaN(d.getTime()), "invalid created_time"),
  spend: z.string(),
  date_start: z.iso.date(),
  impressions: z.string().regex(/^\d+$/).optional(),
  adset_effective_status: z.string().optional(),
  /** Graph returns budgets as minor-unit integer strings. */
  adset_daily_budget: z.string().regex(/^\d+$/).optional(),
  ad_review_feedback: z.record(z.string(), z.unknown()).optional(),
});
export type InsightsRow = z.infer<typeof InsightsRow>;
/** What a caller (the simulator, a mock Graph API) hands in: the wire shape before parsing. */
export type InsightsWireRow = z.input<typeof InsightsRow>;

export interface IngestOpts {
  clock: Clock;
  vocab: Vocabulary;
  /** The ad account's market; a name that won't parse can't tell us. */
  marketCode: string;
  origin: Origin;
  simRunId: string;
  /** ACTIVE ads older than this with zero spend raise not_spending. */
  notSpendingAfterMs?: number;
}

export interface RaisedFlag {
  kind: "wont_parse" | "renamed_live_ad" | "not_spending";
  subject: string;
  detail: Record<string, unknown>;
}

export interface AdSummary {
  adId: string;
  name: string;
  creativeKey: string | null;
  parseStatus: "ok" | "wont_parse";
  effectiveStatus: string;
  spendMinor: number;
  names: string[];
}

export interface IngestResult {
  ads: AdSummary[];
  flags: RaisedFlag[];
  historyRows: number;
}

/** Explain zero spend using only fields the row carries. */
export function likelyNotSpendingCause(r: InsightsRow): string {
  if (r.adset_effective_status && r.adset_effective_status !== "ACTIVE") return `ad set is ${r.adset_effective_status}`;
  if (r.adset_daily_budget === "0") return "ad set daily budget is 0";
  if (r.ad_review_feedback && Object.keys(r.ad_review_feedback).length)
    return `creative rejected in review: ${Object.keys(r.ad_review_feedback).join(", ")}`;
  if (r.impressions === undefined || r.impressions === "0") return "never delivered: 0 impressions while ad and ad set are ACTIVE (audience or bid too narrow)";
  return "delivering but billed 0: check billing event and payment method";
}

const BATCH = 1000;
async function insertBatched<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += BATCH) await insert(rows.slice(i, i + BATCH));
}

/** Upsert ad instances from Insights rows, keep name history, raise wont_parse / renamed_live_ad / not_spending. */
export async function ingestInsights(db: Db, input: unknown[], opts: IngestOpts): Promise<IngestResult> {
  const rows = z.array(InsightsRow).parse(input);
  const byAd = new Map<string, InsightsRow[]>();
  for (const r of rows) byAd.set(r.ad_id, [...(byAd.get(r.ad_id) ?? []), r]);
  const ids = [...byAd.keys()];
  const existing = new Map(
    ids.length ? (await db.select().from(adInstances).where(inArray(adInstances.adId, ids))).map((a) => [a.adId, a]) : [],
  );
  const now = opts.clock.now();
  const minAge = opts.notSpendingAfterMs ?? 48 * HOUR;
  const raised: RaisedFlag[] = [];
  const history: (typeof adNameHistory.$inferInsert)[] = [];
  const upserts: (typeof adInstances.$inferInsert)[] = [];
  const ads: AdSummary[] = [];

  for (const [adId, list] of byAd) {
    list.sort((a, b) => a.date_start.localeCompare(b.date_start));
    const last = list[list.length - 1]!;
    const prev = existing.get(adId);
    // Name sequence as seen, day by day; a change against the stored or the previous day's name is a rename.
    const names: string[] = [];
    let current = prev?.name ?? null;
    for (const r of list) {
      if (r.ad_name === current) continue;
      if (current !== null && (r.effective_status === "ACTIVE" || prev?.effectiveStatus === "ACTIVE"))
        raised.push({ kind: "renamed_live_ad", subject: adId, detail: { from: current, to: r.ad_name, seenOn: r.date_start } });
      history.push({ adId, name: r.ad_name, seenAt: new Date(`${r.date_start}T00:00:00Z`), origin: opts.origin, simRunId: opts.simRunId });
      names.push(r.ad_name);
      current = r.ad_name;
    }
    const verdict = lintName(last.ad_name, opts.vocab);
    const parsed = verdict.ok ? parseAdName(last.ad_name, opts.vocab) : null;
    const ok = parsed?.ok === true;
    if (!verdict.ok)
      raised.push({ kind: "wont_parse", subject: adId, detail: { name: last.ad_name, reason: verdict.reason, suggestion: verdict.suggestion ?? null, guessed: verdict.guessed ?? false } });
    const spendMinor = list.reduce((s, r) => s + parseDecimal(r.spend), 0);
    const created = last.created_time;
    if (last.effective_status === "ACTIVE" && now.getTime() - created.getTime() > minAge && spendMinor === 0)
      raised.push({
        kind: "not_spending",
        subject: adId,
        detail: { name: last.ad_name, createdTime: created.toISOString(), hoursLive: Math.floor((now.getTime() - created.getTime()) / HOUR), likelyCause: likelyNotSpendingCause(last) },
      });
    upserts.push({
      adId,
      campaignId: last.campaign_id,
      adsetId: last.adset_id,
      marketCode: opts.marketCode,
      name: last.ad_name,
      creativeKey: ok ? parsed.creativeKey : null,
      parsed: ok ? parsed.parts : null,
      parseStatus: ok ? "ok" : "wont_parse",
      effectiveStatus: last.effective_status,
      createdTime: created,
      origin: opts.origin,
      simRunId: opts.simRunId,
    });
    ads.push({ adId, name: last.ad_name, creativeKey: ok ? parsed.creativeKey : null, parseStatus: ok ? "ok" : "wont_parse", effectiveStatus: last.effective_status, spendMinor, names });
  }

  const seen = new Set<string>();
  const unique = raised.filter((f) => !seen.has(`${f.kind}|${f.subject}`) && seen.add(`${f.kind}|${f.subject}`));
  await insertBatched(upserts, (chunk) =>
    db
      .insert(adInstances)
      .values(chunk)
      .onConflictDoUpdate({
        target: adInstances.adId,
        set: {
          campaignId: sql`excluded.campaign_id`,
          adsetId: sql`excluded.adset_id`,
          name: sql`excluded.name`,
          creativeKey: sql`excluded.creative_key`,
          parsed: sql`excluded.parsed`,
          parseStatus: sql`excluded.parse_status`,
          effectiveStatus: sql`excluded.effective_status`,
        },
      }),
  );
  await insertBatched(history, (chunk) => db.insert(adNameHistory).values(chunk));
  await insertBatched(unique, (chunk) =>
    db
      .insert(flags)
      .values(chunk.map((f) => ({ ...f, raisedAt: now, origin: opts.origin, simRunId: opts.simRunId })))
      .onConflictDoNothing(),
  );
  return { ads, flags: unique, historyRows: history.length };
}
