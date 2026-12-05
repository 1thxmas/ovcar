import { repoPath } from "@/repo-path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { breeds, copyBlocks, funnels, landers, markets, meta, prices, products, shortlinks, slotVersions, streams } from "@/db/schema";
import { loadProducts, type MarketConfig } from "@/markets/config";

export const SEED_VERSION = "sl2-1";
/** Seed time anchor: the simulated world ends here. Real "now" is used only for real traffic. */
export const SEED_EPOCH = new Date("2026-11-30T00:00:00Z");
/** Slug of the generic lander every seeded market carries. */
export const GENERIC_SLUG = "gelenk-fit";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const readJson = (p: string) => JSON.parse(fs.readFileSync(repoPath(p), "utf8")) as unknown;

/** Wipe everything the seed owns. Real rows younger than 30 days survive (PLAN D12). */
export async function wipe(db: Db): Promise<void> {
  await db.execute(sql`
    DELETE FROM orders WHERE origin <> 'real' OR created_at < now() - interval '30 days';
    DELETE FROM events WHERE origin <> 'real' OR ts < now() - interval '30 days';
    DELETE FROM clicks WHERE origin <> 'real' OR ts < now() - interval '30 days';
    DELETE FROM visitors v WHERE (origin <> 'real' OR created_at < now() - interval '30 days')
      AND NOT EXISTS (SELECT 1 FROM clicks c WHERE c.visitor_id = v.id);
    UPDATE clicks SET slot_version_id = NULL, lander_id = NULL WHERE origin = 'real';
    DELETE FROM flags; DELETE FROM trap_runs; DELETE FROM job_steps; DELETE FROM jobs;
    DELETE FROM ad_name_history; DELETE FROM ad_instances; DELETE FROM customers;
    DELETE FROM coupon_attempts; DELETE FROM carts; DELETE FROM coupons; DELETE FROM outbox;
    DELETE FROM mock_vendor; DELETE FROM insights_snapshots;
    DELETE FROM shortlinks; DELETE FROM slot_versions; DELETE FROM streams; DELETE FROM funnels;
    DELETE FROM copy_blocks; DELETE FROM landers; DELETE FROM prices; DELETE FROM breeds;
    UPDATE markets SET status = 'draft', live_audit_run_id = NULL, live_audit_passed = NULL;
    DELETE FROM audit_runs; DELETE FROM markets; DELETE FROM products;
  `);
}

export async function insertCatalogue(db: Db, at: Date, cfgs: MarketConfig[]) {
  await db.insert(products).values(loadProducts());
  await db.insert(breeds).values(readJson("fixtures/breeds.json") as (typeof breeds.$inferInsert)[]);
  for (const m of cfgs) {
    await db.insert(markets).values({
      code: m.code,
      status: "draft",
      locale: m.locale,
      currency: m.currency,
      hosts: m.hosts,
      pathPrefix: m.pathPrefix,
      vatRateBp: m.vatRateBp,
      shippingMinor: m.shippingMinor,
      metaPixelId: m.metaPixelId,
      metaDatasetId: m.metaDatasetId,
      klaviyoListId: m.klaviyoListId,
      legal: m.legal,
      derivesCopyFrom: m.derivesCopyFrom?.market ?? null,
      launchScope: m.launchScope,
    });
    const rows = Object.entries(m.prices).flatMap(([product, packs]) =>
      Object.entries(packs).map(([pack, minor]) => ({ marketCode: m.code, productCode: product, pack: Number(pack), amountMinor: minor, validFrom: new Date(at.getTime() - 90 * 86_400_000) })),
    );
    await db.insert(prices).values(rows);
  }
}

export async function insertLander(
  db: Db,
  l: { marketCode: string; productCode: string; type: string; breedCode: string | null; slug: string; copy: Record<string, string>; at: Date; sourceLanderId?: string | null; jobId?: string | null; origin?: "seed" | "synthetic" | "real" },
) {
  const [row] = await db
    .insert(landers)
    .values({ marketCode: l.marketCode, productCode: l.productCode, type: l.type, breedCode: l.breedCode, slug: l.slug, sourceLanderId: l.sourceLanderId ?? null, jobId: l.jobId ?? null, origin: l.origin ?? "seed", createdAt: l.at, updatedAt: l.at })
    .returning();
  if (!row) throw new Error("lander insert failed");
  await db.insert(copyBlocks).values(
    Object.entries(l.copy).map(([key, text]) => ({ landerId: row.id, key, text, contentHash: hash(text), source: "fixture", promptVersion: "fixture", lintStatus: "pass" })),
  );
  return row;
}

/** A funnel with one stream and slot 1 v1 pointing at a lander or an app path. */
export async function insertFunnel(db: Db, f: { slug: string; marketCode: string; productCode: string | null; landerId?: string; targetPath?: string; at: Date; jobId?: string | null }) {
  await db.insert(funnels).values({ slug: f.slug, marketCode: f.marketCode, productCode: f.productCode, jobId: f.jobId ?? null, createdAt: f.at });
  const [s] = await db.insert(streams).values({ funnelSlug: f.slug, createdAt: f.at }).returning();
  if (!s) throw new Error("stream insert failed");
  const [v] = await db
    .insert(slotVersions)
    .values({ streamId: s.id, slotNo: 1, version: 1, landerId: f.landerId ?? null, targetPath: f.targetPath ?? null, validFrom: f.at })
    .returning();
  if (!v) throw new Error("slot insert failed");
  return { streamId: s.id, slotVersionId: v.id };
}

export async function seedVersion(db: Db): Promise<string | null> {
  const [row] = await db.select().from(meta).where(sql`${meta.key} = 'seed_version'`);
  return row?.value ?? null;
}

export async function setSeedVersion(db: Db, v: string) {
  await db.insert(meta).values({ key: "seed_version", value: v }).onConflictDoUpdate({ target: meta.key, set: { value: v } });
}

export { readJson, shortlinks };
