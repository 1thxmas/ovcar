import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { markets } from "@/db/schema";
import { auditMarketLanders } from "@/audit/lander";
import { recordMarketAudit } from "@/audit/golive";
import { VirtualClock } from "@/domain/clock";
import { transformCopy } from "@/landers/locale";
import { loadMarketConfigs, type MarketConfig } from "@/markets/config";
import { simulate } from "@/sim/simulate";
import { ensureBreedFunnelsForSim } from "@/sim/ensure-breed-funnels-temp"; // SL1-C temp: delete after merge
import { seedBreedLanders } from "./landers";
import { GENERIC_SLUG, insertCatalogue, insertFunnel, insertLander, readJson, SEED_EPOCH, SEED_VERSION, seedVersion, setSeedVersion, shortlinks, wipe } from "./world";

export interface SeedOpts {
  force?: boolean;
  secret: string;
  shopOrigin: string;
  checkoutOrigin: string;
}

/** The visitor's own click enters here (brief §7): /s/prijava → /go/prijava → /. */
export const APPLICATION_FUNNEL = "prijava";

export async function seedAll(db: Db, opts: SeedOpts): Promise<"seeded" | "current"> {
  if (!opts.force && (await seedVersion(db)) === SEED_VERSION) return "current";
  const at = SEED_EPOCH;
  const cfgs = loadMarketConfigs();
  const seeded = cfgs.filter((c) => c.seededLive); // a task-opened market does not exist until its task runs
  await wipe(db);
  await insertCatalogue(db, at, seeded);
  const generic = readJson("fixtures/copy/generic.de-DE.json") as Record<string, Record<string, string>>;
  const source = seeded.find((c) => c.derivesCopyFrom === null);
  if (!source) throw new Error("no source market");
  for (const m of seeded) {
    const copy = Object.fromEntries(
      Object.entries(generic.JF ?? {}).map(([k, v]) => [k, m.derivesCopyFrom ? transformCopy(v, m.derivesCopyFrom.transform) : v]),
    );
    const lander = await insertLander(db, { marketCode: m.code, productCode: "JF", type: "TSL", breedCode: null, slug: GENERIC_SLUG, copy, at });
    await insertFunnel(db, { slug: `${m.pathPrefix.slice(1)}-jf`, marketCode: m.code, productCode: "JF", landerId: lander.id, at });
  }
  await insertFunnel(db, { slug: APPLICATION_FUNNEL, marketCode: source.code, productCode: null, targetPath: "/", at });
  await db.insert(shortlinks).values({ code: APPLICATION_FUNNEL, target: `/go/${APPLICATION_FUNNEL}`, createdAt: at });
  for (const m of seeded) await auditAndGoLive(db, m, opts, at);
  await seedBreedLanders(db, { ...opts, at });
  await ensureBreedFunnelsForSim(db, at); // SL1-C temp: delete after merge
  await simulate(db, { at, seed: 20261130 });
  await setSeedVersion(db, SEED_VERSION);
  return "seeded";
}

/** Run the full market audit for every lander of a market; a pass is the only way to live. */
export async function auditAndGoLive(db: Db, m: MarketConfig, opts: SeedOpts, at: Date) {
  const audits = await auditMarketLanders(db, new VirtualClock(at), opts, m.code);
  if (audits.length === 0) throw new Error(`no lander for ${m.code}`);
  const passed = audits.every((a) => a.passed);
  await recordMarketAudit(db, m.code, passed, audits, at);
  const [row] = await db.select({ status: markets.status }).from(markets).where(eq(markets.code, m.code));
  if (row?.status !== "live") {
    const failing = audits.flatMap((a) => a.checks.filter((c) => !c.ok).map((c) => `${a.slug} ${c.id}: ${c.detail}`));
    throw new Error(`${m.code} failed its audit: ${failing.join("; ")}`);
  }
}
