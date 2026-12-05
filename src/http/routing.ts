import { and, desc, eq, isNull } from "drizzle-orm";
import { funnels, landers, markets, slotVersions, streams } from "@/db/schema";
import type { Deps } from "./deps";

export interface ResolvedSlot {
  funnelSlug: string;
  marketCode: string;
  slotVersionId: string;
  landerId: string | null;
  marketStatus: string;
  /** Path the visitor lands on: the lander's market path, or the app path of a target slot. */
  path: string;
}

/** The stream's current slot version (slot 1, open-ended, highest version). */
export async function resolveFunnel(deps: Deps, slug: string): Promise<ResolvedSlot | null> {
  const [row] = await deps.db
    .select({
      funnelSlug: funnels.slug,
      marketCode: funnels.marketCode,
      slotVersionId: slotVersions.id,
      landerId: slotVersions.landerId,
      targetPath: slotVersions.targetPath,
      landerSlug: landers.slug,
      pathPrefix: markets.pathPrefix,
      marketStatus: markets.status,
    })
    .from(funnels)
    .innerJoin(streams, eq(streams.funnelSlug, funnels.slug))
    .innerJoin(slotVersions, and(eq(slotVersions.streamId, streams.id), eq(slotVersions.slotNo, 1), isNull(slotVersions.validTo)))
    .innerJoin(markets, eq(markets.code, funnels.marketCode))
    .leftJoin(landers, eq(landers.id, slotVersions.landerId))
    .where(eq(funnels.slug, slug))
    .orderBy(desc(slotVersions.version))
    .limit(1);
  if (!row) return null;
  const path = row.targetPath ?? `${row.pathPrefix}/${row.landerSlug}`;
  return { funnelSlug: row.funnelSlug, marketCode: row.marketCode, slotVersionId: row.slotVersionId, landerId: row.landerId, marketStatus: row.marketStatus, path };
}
