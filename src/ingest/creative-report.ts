import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adInstances, clicks, orders } from "@/db/schema";

export interface CreativeRow {
  key: string;
  orders: number;
  adIds: string[];
  names: string[];
}

/**
 * Orders per creative, two ways. As reported: keyed by the ad name the click carried (sub4), the
 * by-hand spreadsheet view. Healed: the ad instance from sub3 (ad_id) gives the parsed name's creative
 * key, so a renamed ad stays one row and one creative in several ad sets aggregates into one row.
 */
export async function creativeReport(db: Db, orderIds: string[]): Promise<{ asReported: CreativeRow[]; healed: CreativeRow[] }> {
  if (!orderIds.length) return { asReported: [], healed: [] };
  const rows = await db
    .select({ orderId: orders.id, adId: clicks.sub3, name: clicks.sub4, creativeKey: adInstances.creativeKey })
    .from(orders)
    .innerJoin(clicks, eq(clicks.id, orders.attributedClickId))
    .leftJoin(adInstances, eq(adInstances.adId, clicks.sub3))
    .where(inArray(orders.id, orderIds));
  const group = (keyOf: (r: (typeof rows)[number]) => string) => {
    const out = new Map<string, CreativeRow>();
    for (const r of rows) {
      const k = keyOf(r);
      const g = out.get(k) ?? { key: k, orders: 0, adIds: [], names: [] };
      g.orders++;
      if (r.adId && !g.adIds.includes(r.adId)) g.adIds.push(r.adId);
      if (r.name && !g.names.includes(r.name)) g.names.push(r.name);
      out.set(k, g);
    }
    return [...out.values()].sort((a, b) => b.orders - a.orders || a.key.localeCompare(b.key));
  };
  return {
    asReported: group((r) => r.name ?? "(no name)"),
    healed: group((r) => r.creativeKey ?? `unparsed:${r.adId ?? "?"}`),
  };
}
