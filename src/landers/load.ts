import { and, asc, desc, eq, lte } from "drizzle-orm";
import type { Db } from "@/db/client";
import { breeds, copyBlocks, landers, markets, prices, products } from "@/db/schema";
import type { Currency } from "@/domain/money";

export type MarketRow = typeof markets.$inferSelect;
export interface LegalPages {
  impressum: { title: string; body: string };
  datenschutz: { title: string; body: string };
  agb: { title: string; body: string };
}

export interface LanderData {
  market: MarketRow & { currency: Currency; legal: LegalPages };
  lander: typeof landers.$inferSelect;
  product: typeof products.$inferSelect;
  breedName: string | null;
  copy: Record<string, string>;
  /** Current price per pack for this lander's product in this market. */
  prices: { pack: number; minor: number }[];
  /** Other live markets carrying the same lander slug, for hreflang. */
  alternates: { locale: string; pathPrefix: string }[];
}

export async function marketByPrefix(db: Db, prefix: string) {
  const [m] = await db.select().from(markets).where(eq(markets.pathPrefix, prefix));
  return m ?? null;
}

/** Current price list (latest valid_from at or before `at`) for one market and product. */
export async function currentPrices(db: Db, marketCode: string, productCode: string, at: Date) {
  const rows = await db
    .select({ pack: prices.pack, minor: prices.amountMinor, validFrom: prices.validFrom })
    .from(prices)
    .where(and(eq(prices.marketCode, marketCode), eq(prices.productCode, productCode), lte(prices.validFrom, at)))
    .orderBy(asc(prices.pack), desc(prices.validFrom));
  const seen = new Map<number, number>();
  for (const r of rows) if (!seen.has(r.pack)) seen.set(r.pack, r.minor);
  return [...seen].map(([pack, minor]) => ({ pack, minor }));
}

export async function loadLander(db: Db, marketPrefix: string, slug: string, at: Date): Promise<LanderData | null> {
  const market = await marketByPrefix(db, marketPrefix);
  if (!market) return null;
  const [lander] = await db.select().from(landers).where(and(eq(landers.marketCode, market.code), eq(landers.slug, slug)));
  if (!lander) return null;
  const [product] = await db.select().from(products).where(eq(products.code, lander.productCode));
  if (!product) return null;
  const blocks = await db.select({ key: copyBlocks.key, text: copyBlocks.text }).from(copyBlocks).where(eq(copyBlocks.landerId, lander.id));
  let breedName: string | null = null;
  if (lander.breedCode) {
    const [b] = await db.select().from(breeds).where(eq(breeds.code, lander.breedCode));
    const names = (b?.names ?? {}) as Record<string, string>;
    breedName = names[market.locale] ?? Object.values(names)[0] ?? null;
  }
  const alts = await db
    .select({ locale: markets.locale, pathPrefix: markets.pathPrefix })
    .from(landers)
    .innerJoin(markets, eq(markets.code, landers.marketCode))
    .where(and(eq(landers.slug, slug), eq(markets.status, "live")));
  return {
    market: market as LanderData["market"],
    lander,
    product,
    breedName,
    copy: Object.fromEntries(blocks.map((b) => [b.key, b.text])),
    prices: await currentPrices(db, market.code, lander.productCode, at),
    alternates: alts,
  };
}
