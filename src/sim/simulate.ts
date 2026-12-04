import fs from "node:fs";
import path from "node:path";
import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { adInstances, adNameHistory, breeds, clicks, events, flags, funnels, landers, orders, slotVersions, streams, visitors } from "@/db/schema";
import { DAY, VirtualClock } from "@/domain/clock";
import { ingestInsights } from "@/ingest/insights";
import { loadVocabulary, sourceMarket } from "@/ingest/vocab";
import { currentPrices } from "@/landers/load";
import { buildWorld, type WorldBreed, type WorldInput } from "./world";

export const SimConfig = z.object({
  campaignName: z.string(),
  days: z.number().int().min(1).max(60),
  /** Ship line 2 marker: a campaign whose platform-reported purchase value disagrees with the store's. */
  reportedValueMismatch: z.object({ market: z.string(), campaignId: z.string().regex(/^\d+$/), reportedValueBp: z.number().int(), note: z.string() }),
});
export const loadSimConfig = () => SimConfig.parse(JSON.parse(fs.readFileSync(path.join(process.cwd(), "config", "sim.json"), "utf8")));

const BATCH = 1000;
async function batched<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += BATCH) await insert(rows.slice(i, i + BATCH));
}

/** Read what the world needs from the database: breed funnels (skipping breeds without one), prices, swap target. */
export async function loadWorldInput(db: Db, opts: { at: Date; seed: number }): Promise<WorldInput> {
  const m = sourceMarket();
  const cfg = loadSimConfig();
  const prefix = m.pathPrefix.slice(1);
  const breedRows = await db.select().from(breeds).orderBy(asc(breeds.code));
  const slugs = breedRows.map((b) => `${prefix}-jf-${b.slug}`);
  const slots = slugs.length
    ? await db
        .select({ funnelSlug: funnels.slug, streamId: streams.id, slotVersionId: slotVersions.id, landerId: landers.id, landerSlug: landers.slug })
        .from(funnels)
        .innerJoin(streams, eq(streams.funnelSlug, funnels.slug))
        .innerJoin(slotVersions, and(eq(slotVersions.streamId, streams.id), eq(slotVersions.slotNo, 1), eq(slotVersions.version, 1)))
        .innerJoin(landers, eq(landers.id, slotVersions.landerId))
        .where(inArray(funnels.slug, slugs))
    : [];
  const bySlug = new Map(slots.map((s) => [s.funnelSlug, s]));
  const worldBreeds: WorldBreed[] = breedRows.flatMap((b) => {
    const s = bySlug.get(`${prefix}-jf-${b.slug}`);
    return s ? [{ code: b.code, slug: b.slug, ...s }] : [];
  });
  const [generic] = await db
    .select({ landerId: landers.id, landerSlug: landers.slug })
    .from(landers)
    .where(and(eq(landers.marketCode, m.code), eq(landers.productCode, "JF"), isNull(landers.breedCode)))
    .orderBy(asc(landers.slug))
    .limit(1);
  const fallback = worldBreeds[4] ? { landerId: worldBreeds[4].landerId, landerSlug: worldBreeds[4].landerSlug } : null;
  return {
    at: opts.at,
    seed: opts.seed,
    days: cfg.days,
    market: { code: m.code, pathPrefix: m.pathPrefix, currency: m.currency, vatRateBp: m.vatRateBp, shippingMinor: m.shippingMinor },
    landerType: m.launchScope.landerTypes[0] ?? "TSL",
    breeds: worldBreeds,
    swapTo: generic ?? fallback,
    prices: await currentPrices(db, m.code, "JF", opts.at),
  };
}

/**
 * 21 days of the JF breed campaign in the source market: ads (through the minimal ingest), clicks and
 * orders in the store lens (origin seed), ground truth as events of type "truth", and the seeded
 * defects. Rerunnable: it first removes its own run's rows.
 */
export async function simulate(db: Db, opts: { at: Date; seed: number }): Promise<void> {
  const input = await loadWorldInput(db, opts);
  const w = buildWorld(input);
  const own = <T extends { origin: unknown; simRunId: unknown }>(t: T) => sql`${t.origin} = 'seed' AND ${t.simRunId} = ${w.runId}`;
  for (const t of [orders, events, clicks, visitors, flags, adNameHistory, adInstances]) await db.delete(t).where(own(t));
  if (!input.breeds.length) return;

  // The breed slots serve from the first simulated day: backdate v1's valid_from (lander_id untouched).
  const windowStart = new Date(opts.at.getTime() - input.days * DAY);
  await db
    .update(slotVersions)
    .set({ validFrom: windowStart })
    .where(and(inArray(slotVersions.id, input.breeds.map((b) => b.slotVersionId)), gt(slotVersions.validFrom, windowStart)));

  // Seeded defect: a slot swap on day 12. A new version closes the old one; lander_id is never updated.
  if (w.defects.swap) {
    const s = w.defects.swap;
    await db.update(slotVersions).set({ validTo: s.validFrom }).where(eq(slotVersions.id, s.fromSlotVersionId));
    await db
      .insert(slotVersions)
      .values({ id: s.newSlotVersionId, streamId: s.streamId, slotNo: 1, version: 2, landerId: s.landerId, validFrom: s.validFrom })
      .onConflictDoNothing();
  }

  await ingestInsights(db, w.insights, {
    clock: new VirtualClock(opts.at),
    vocab: loadVocabulary(),
    marketCode: input.market.code,
    origin: "seed",
    simRunId: w.runId,
  });
  await batched(w.visitors, (c) => db.insert(visitors).values(c.map((v) => ({ ...v, origin: "seed" as const, simRunId: w.runId }))));
  await batched(w.clicks, (c) => db.insert(clicks).values(c));
  await batched(w.orders, (c) => db.insert(orders).values(c));
  const cfg = loadSimConfig();
  const truth = [
    ...w.truth.map((t) => ({ ts: t.ts, type: "truth", visitorId: t.visitorId, payload: { kind: "order_cause", ...t, ts: undefined } })),
    { ts: opts.at, type: "truth", visitorId: null, payload: { kind: "reported_value_mismatch", ...cfg.reportedValueMismatch } },
    { ts: opts.at, type: "truth", visitorId: null, payload: { kind: "seeded_defects", campaignId: w.campaignId, ...w.defects } },
  ];
  await batched(truth, (c) => db.insert(events).values(c.map((e) => ({ ...e, origin: "seed" as const, simRunId: w.runId }))));
}
