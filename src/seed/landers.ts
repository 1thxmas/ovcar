import type { Db } from "@/db/client";
import { breedFunnelSlug, breedLanderSlug, readBreeds, readCopyFixture } from "@/landers/copy";
import { loadProducts, sourceMarketConfig } from "@/markets/config";
import type { SeedOpts } from "./run";
import { insertFunnel, insertLander } from "./world";

/** The product of the seeded breed campaign (brief §3: 25 seeded JF landers). */
export const SEEDED_BREED_PRODUCT = "JF";

/** The 25 seeded JF breed landers in the source market, each with a funnel, a stream and slot v1. */
export async function seedBreedLanders(db: Db, opts: SeedOpts & { at: Date }): Promise<void> {
  const market = sourceMarketConfig();
  const product = loadProducts().find((p) => p.code === SEEDED_BREED_PRODUCT);
  if (!product) throw new Error(`no product ${SEEDED_BREED_PRODUCT}`);
  const copy = readCopyFixture(product.code, market.locale);
  for (const breed of readBreeds()) {
    const blocks = copy[breed.code];
    if (!blocks) throw new Error(`no ${product.code} copy for breed ${breed.code}`);
    const lander = await insertLander(db, {
      marketCode: market.code,
      productCode: product.code,
      type: "TSL",
      breedCode: breed.code,
      slug: breedLanderSlug(product.name, breed.slug),
      copy: blocks,
      at: opts.at,
    });
    await insertFunnel(db, { slug: breedFunnelSlug(market.pathPrefix, product.code, breed.slug), marketCode: market.code, productCode: product.code, landerId: lander.id, at: opts.at });
  }
}
