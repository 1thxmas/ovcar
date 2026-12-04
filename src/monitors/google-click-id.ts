import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { clicks, flags, orders } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import type { Origin } from "@/http/deps";

export interface GoogleClickIdScope {
  marketCode: string;
  origin: Origin;
  simRunId: string;
  since: Date;
  until: Date;
}

export interface GoogleClickIdStats {
  googleOrders: number;
  withoutClickId: number;
  /** withoutClickId / googleOrders in basis points (integer). */
  shareBp: number;
}

/**
 * Share of Google-sourced orders (the attributed click says utm_source=google or carries a Google
 * click ID) whose click has no gclid, gbraid or wbraid. Above the threshold something between the ad
 * and /go is stripping parameters (trap 5): raise google_no_click_id.
 */
export async function monitorGoogleClickIds(
  db: Db,
  scope: GoogleClickIdScope,
  opts: { clock: Clock; thresholdBp?: number; minOrders?: number },
): Promise<{ stats: GoogleClickIdStats; flag: { kind: string; subject: string; detail: Record<string, unknown> } | null }> {
  const thresholdBp = opts.thresholdBp ?? 2000;
  const minOrders = opts.minOrders ?? 3;
  const [row] = await db
    .select({
      google: sql<number>`count(*)::int`,
      noId: sql<number>`count(*) FILTER (WHERE ${clicks.gclid} IS NULL AND ${clicks.gbraid} IS NULL AND ${clicks.wbraid} IS NULL)::int`,
    })
    .from(orders)
    .innerJoin(clicks, eq(clicks.id, orders.attributedClickId))
    .where(
      and(
        eq(orders.marketCode, scope.marketCode),
        eq(orders.origin, scope.origin),
        eq(orders.simRunId, scope.simRunId),
        gte(orders.createdAt, scope.since),
        lt(orders.createdAt, scope.until),
        sql`(lower(${clicks.utmSource}) = 'google' OR ${clicks.gclid} IS NOT NULL OR ${clicks.gbraid} IS NOT NULL OR ${clicks.wbraid} IS NOT NULL)`,
      ),
    );
  const googleOrders = row?.google ?? 0;
  const withoutClickId = row?.noId ?? 0;
  const stats = { googleOrders, withoutClickId, shareBp: googleOrders ? Math.round((withoutClickId * 10_000) / googleOrders) : 0 };
  if (googleOrders < minOrders || stats.shareBp <= thresholdBp) return { stats, flag: null };
  const flag = {
    kind: "google_no_click_id",
    subject: `${scope.marketCode}:${scope.since.toISOString().slice(0, 10)}`,
    detail: { ...stats, thresholdBp, since: scope.since.toISOString(), until: scope.until.toISOString(), likelyCause: "a redirect between the ad and /go drops gclid, gbraid and wbraid" },
  };
  await db
    .insert(flags)
    .values({ ...flag, raisedAt: opts.clock.now(), origin: scope.origin, simRunId: scope.simRunId })
    .onConflictDoNothing();
  return { stats, flag };
}
