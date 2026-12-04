import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { markets } from "@/db/schema";
import { auditLanderHtml } from "@/audit/lander";
import { recordMarketAudit } from "@/audit/golive";
import { loadLander } from "@/landers/load";
import { renderLander } from "@/landers/render";
import { transformCopy } from "@/landers/locale";
import { loadMarketConfigs, type MarketConfig } from "@/markets/config";
import { sign } from "@/tracking/token";
import { simulate } from "@/sim/simulate";
import { ensureBreedFunnelsForSim } from "@/sim/ensure-breed-funnels-temp"; // SL1-C temp: delete after merge
import { seedBreedLanders } from "./landers";
import { insertCatalogue, insertFunnel, insertLander, readJson, SEED_EPOCH, SEED_VERSION, seedVersion, setSeedVersion, shortlinks, wipe } from "./world";

export interface SeedOpts {
  force?: boolean;
  secret: string;
  shopOrigin: string;
  checkoutOrigin: string;
}

const GENERIC_SLUG = "gelenk-fit";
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

/** Run the lander audit for every lander of a market; a pass is the only way to live. */
export async function auditAndGoLive(db: Db, m: MarketConfig, opts: SeedOpts, at: Date) {
  const d = await loadLander(db, m.pathPrefix, GENERIC_SLUG, at);
  if (!d) throw new Error(`no lander for ${m.code}`);
  const html = renderLander(d, { shopOrigin: opts.shopOrigin, checkoutOrigin: opts.checkoutOrigin, clickToken: sign(opts.secret, "click", "00000000-0000-4000-8000-000000000000") });
  const checks = auditLanderHtml(html, { marketPath: m.pathPrefix, locale: m.locale, currency: m.currency, checkoutOrigin: opts.checkoutOrigin, prices: d.prices });
  const passed = checks.every((c) => c.ok);
  await recordMarketAudit(db, m.code, passed, [{ slug: GENERIC_SLUG, checks }], at);
  const [row] = await db.select({ status: markets.status }).from(markets).where(eq(markets.code, m.code));
  if (row?.status !== "live") throw new Error(`${m.code} failed its audit: ${JSON.stringify(checks)}`);
}
