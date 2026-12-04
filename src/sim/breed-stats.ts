import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

export interface BreedStat {
  breedCode: string;
  clicks: number;
  orders: number;
  /** Sum of purchaseValue(): net of VAT, after discount, excluding shipping, in market currency. */
  revenueMinor: number;
  /** orders / clicks, 0 when there are no clicks. */
  conversionRate: number;
}

/**
 * Per breed for one market and product, seed rows only: clicks that landed on the breed's lander and
 * the orders attributed to those clicks. Keyed by the lander of the click (its slot version), so a
 * swapped slot's later clicks count for the lander they really saw. Sorted by revenue, highest first.
 */
export async function breedStats(db: Db, marketCode: string, productCode: string): Promise<BreedStat[]> {
  const rows = await db.execute<{ breed_code: string; clicks: string; orders: string; revenue_minor: string }>(sql`
    SELECT l.breed_code,
           count(DISTINCT c.id) AS clicks,
           count(DISTINCT o.id) AS orders,
           coalesce(sum(o.subtotal_minor - o.discount_minor - o.vat_minor), 0) AS revenue_minor
    FROM landers l
    JOIN clicks c ON c.lander_id = l.id AND c.origin = 'seed'
    LEFT JOIN orders o ON o.attributed_click_id = c.id AND o.origin = 'seed' AND o.status = 'paid' AND o.product_code = ${productCode}
    WHERE l.market_code = ${marketCode} AND l.product_code = ${productCode} AND l.breed_code IS NOT NULL
    GROUP BY l.breed_code
  `);
  return rows
    .map((r) => {
      const clicks = Number(r.clicks);
      const orders = Number(r.orders);
      return { breedCode: r.breed_code, clicks, orders, revenueMinor: Number(r.revenue_minor), conversionRate: clicks ? orders / clicks : 0 };
    })
    .sort((a, b) => b.revenueMinor - a.revenueMinor || a.breedCode.localeCompare(b.breedCode));
}
