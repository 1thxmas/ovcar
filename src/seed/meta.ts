import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adInstances, adNameHistory, clicks, events, funnels, insightsSnapshots, orders, slotVersions, streams, visitors } from "@/db/schema";
import { DAY, HOUR, VirtualClock } from "@/domain/clock";
import { env } from "@/env";
import { appendSnapshots } from "@/ingest/meta";
import { accountDayOf, addDays } from "@/ingest/timezone";
import { currentPrices } from "@/landers/load";
import { lensAccounts, loadLensWorld, type LensWorld } from "@/sim/meta-lens";
import { buildValueMismatchSlice } from "@/sim/meta-slice";
import { loadSimConfig } from "@/sim/simulate";
import { inProcess } from "@/vendors/fetcher";
import { insightsRequest, pullInsights } from "@/vendors/meta/graph";
import { mockGraph } from "@/vendors/meta/mock-graph";

/** The run simulate() wrote, from its seeded_defects truth event. */
async function mainRun(db: Db): Promise<string | null> {
  const [e] = await db
    .select({ simRunId: events.simRunId })
    .from(events)
    .where(and(eq(events.origin, "seed"), eq(events.type, "truth"), sql`${events.payload}->>'kind' = 'seeded_defects'`))
    .orderBy(desc(events.id))
    .limit(1);
  return e?.simRunId ?? null;
}

export const lensRunIdFor = (mainRunId: string) => `${mainRunId}-lens`;

/**
 * Pull times: three a day (09:00, 15:00, 21:00 account time in winter) on the last three days, each
 * asking for the last seven account days, then one pull of the whole window at the epoch. Recent days
 * show up partial, restated and still maturing; older days settle.
 */
export function pullSchedule(w: LensWorld, at: Date): { fetchedAt: Date; since: string; until: string }[] {
  const out: { fetchedAt: Date; since: string; until: string }[] = [];
  for (const d of [3, 2, 1])
    for (const h of [8, 14, 20]) {
      const fetchedAt = new Date(at.getTime() - d * DAY + h * HOUR);
      const until = accountDayOf(fetchedAt, w.account.timezone);
      const since = addDays(until, -6);
      out.push({ fetchedAt, since: since < w.since ? w.since : since, until });
    }
  out.push({ fetchedAt: at, since: w.since, until: accountDayOf(at, w.account.timezone) });
  return out;
}

/** Run every pull of one account through the Graph adapter against the in-process mock; append what comes back. */
export async function runPulls(db: Db, w: LensWorld, at: Date, simRunId: string | null): Promise<number> {
  const version = env().META_GRAPH_VERSION;
  let n = 0;
  for (const s of pullSchedule(w, at)) {
    const fetcher = inProcess(mockGraph(async (id) => (id === w.account.accountId ? w : null), new VirtualClock(s.fetchedAt), version));
    const pages = await pullInsights(fetcher, insightsRequest({ version, accountId: w.account.accountId, since: s.since, until: s.until }));
    for (const p of pages) n += await appendSnapshots(db, p.body, { request: p.request, fetchedAt: s.fetchedAt, origin: "seed", simRunId });
  }
  return n;
}

const BATCH = 1000;
async function batched<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += BATCH) await insert(rows.slice(i, i + BATCH));
}

/** The value-mismatch campaign's store rows (its own run id), written before the lens reads them. */
async function writeMismatchSlice(db: Db, at: Date, runId: string) {
  const cfg = loadSimConfig();
  const acct = lensAccounts().find((a) => a.marketCode === cfg.reportedValueMismatch.market);
  if (!acct) return;
  const m = acct.market;
  const slug = `${m.pathPrefix.slice(1)}-jf`;
  const [slot] = await db
    .select({ slotVersionId: slotVersions.id, landerId: slotVersions.landerId })
    .from(funnels)
    .innerJoin(streams, eq(streams.funnelSlug, funnels.slug))
    .innerJoin(slotVersions, and(eq(slotVersions.streamId, streams.id), eq(slotVersions.slotNo, 1), eq(slotVersions.version, 1)))
    .where(eq(funnels.slug, slug));
  if (!slot?.landerId) return;
  const s = buildValueMismatchSlice({
    at,
    seed: 901,
    days: cfg.days,
    runId,
    campaignId: cfg.reportedValueMismatch.campaignId,
    market: m,
    landerType: m.launchScope.landerTypes[0] ?? "TSL",
    funnel: { slug, slotVersionId: slot.slotVersionId, landerId: slot.landerId },
    prices: await currentPrices(db, m.code, "JF", at),
  });
  await db.insert(adInstances).values(s.ads);
  await db.insert(adNameHistory).values(s.history);
  await batched(s.visitors, (c) => db.insert(visitors).values(c.map((v) => ({ ...v, origin: "seed" as const, simRunId: runId }))));
  await batched(s.clicks, (c) => db.insert(clicks).values(c));
  await batched(s.orders, (c) => db.insert(orders).values(c));
  await batched(s.truth, (c) => db.insert(events).values(c));
}

/** The Meta lens over the simulated world: the value-mismatch campaign's store rows, then every account's pulls. Runs after simulate(). */
export async function seedMetaLens(db: Db, at: Date): Promise<void> {
  const main = await mainRun(db);
  if (!main) return;
  const runId = lensRunIdFor(main);
  const own = <T extends { origin: unknown; simRunId: unknown }>(t: T) => sql`${t.origin} = 'seed' AND ${t.simRunId} = ${runId}`;
  for (const t of [orders, events, clicks, visitors, adNameHistory, adInstances, insightsSnapshots]) await db.delete(t).where(own(t));
  await writeMismatchSlice(db, at, runId);
  for (const a of lensAccounts()) {
    const w = await loadLensWorld(db, a, at);
    if (w) await runPulls(db, w, at, runId);
  }
}
