/**
 * TEMPORARY (SL1-C worktree only). DELETE AFTER MERGE, together with its one call in src/seed/run.ts.
 * SL1-A's seedBreedLanders() creates the 25 JF breed landers `gelenk-fit-{slug}` and funnels
 * `{prefix}-jf-{slug}` with a stream and slot v1. Until that lands, this creates the same shape so the
 * simulator has breed funnels to drive. Idempotent: anything that already exists is left alone.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { breeds, funnels, landers } from "@/db/schema";
import { sourceMarket } from "@/ingest/vocab";
import { insertFunnel, insertLander, readJson } from "@/seed/world";

export async function ensureBreedFunnelsForSim(db: Db, at: Date): Promise<number> {
  const m = sourceMarket();
  const prefix = m.pathPrefix.slice(1);
  const generic = (readJson("fixtures/copy/generic.de-DE.json") as Record<string, Record<string, string>>).JF ?? {};
  const have = new Set((await db.select({ slug: funnels.slug }).from(funnels)).map((f) => f.slug));
  let made = 0;
  for (const b of await db.select().from(breeds).orderBy(breeds.code)) {
    const funnelSlug = `${prefix}-jf-${b.slug}`;
    if (have.has(funnelSlug)) continue;
    const slug = `gelenk-fit-${b.slug}`;
    const [found] = await db.select().from(landers).where(and(eq(landers.marketCode, m.code), eq(landers.slug, slug)));
    const lander = found ?? (await insertLander(db, { marketCode: m.code, productCode: "JF", type: "TSL", breedCode: b.code, slug, copy: generic, at }));
    await insertFunnel(db, { slug: funnelSlug, marketCode: m.code, productCode: "JF", landerId: lander.id, at });
    made++;
  }
  return made;
}
