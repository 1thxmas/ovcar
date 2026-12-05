import { repoPath } from "@/repo-path";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const LegalPage = z.object({ title: z.string().min(1), body: z.string().min(1) });

export const MarketConfig = z.object({
  code: z.string().regex(/^[A-Z]{2}$/),
  /** Seeded live by the seed (DE, AT, CH); false for a market a task opens. */
  seededLive: z.boolean(),
  locale: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
  currency: z.enum(["EUR", "CHF"]),
  hosts: z.array(z.string()).min(1),
  pathPrefix: z.string().regex(/^\/[a-z]{2}$/),
  vatRateBp: z.number().int().min(0).max(3000),
  shippingMinor: z.number().int().min(0),
  metaPixelId: z.string().regex(/^\d+$/),
  metaDatasetId: z.string().regex(/^\d+$/),
  klaviyoListId: z.string().min(1),
  accountTimezone: z.string().min(1),
  legal: z.object({ impressum: LegalPage, datenschutz: LegalPage, agb: LegalPage }),
  /**
   * Where the market's copy comes from: null for the source market; a locale transform of another
   * market's copy (same language, brief §8); or a translation of its live landers through the pipeline.
   */
  derivesCopyFrom: z
    .union([z.object({ market: z.string(), transform: z.string() }).strict(), z.object({ market: z.string(), translate: z.literal(true) }).strict()])
    .nullable(),
  launchScope: z.object({ products: z.array(z.string()).min(1), landerTypes: z.array(z.string()).min(1) }),
  prices: z.record(z.string(), z.record(z.string().regex(/^\d+$/), z.number().int().positive())),
});
export type MarketConfig = z.infer<typeof MarketConfig>;

/** The locale transform a derived market applies, or null (source market, or a translated market). */
export const transformOf = (c: MarketConfig): string | null => (c.derivesCopyFrom && "transform" in c.derivesCopyFrom ? c.derivesCopyFrom.transform : null);

/** The market a translated market translates its landers from, or null. */
export const translatesFrom = (c: MarketConfig): string | null => (c.derivesCopyFrom && "translate" in c.derivesCopyFrom ? c.derivesCopyFrom.market : null);

export const ProductConfig = z.array(z.object({ code: z.string().regex(/^[A-Z]{2}$/), name: z.string(), claimArea: z.string() }));
export type ProductConfig = z.infer<typeof ProductConfig>;


/** Every market in config/markets/*.json. A new market is a new file, never a code change. */
export function loadMarketConfigs(dir = repoPath("config", "markets")): MarketConfig[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const parsed = MarketConfig.safeParse(JSON.parse(fs.readFileSync(path.join(/* turbopackIgnore: true */ dir, f), "utf8")));
      if (!parsed.success) throw new Error(`config/markets/${f}: ${parsed.error.message}`);
      return parsed.data;
    });
}

/** The seeded market every other market derives its copy from (derivesCopyFrom null). */
export function sourceMarketConfig(cfgs = loadMarketConfigs()): MarketConfig {
  const m = cfgs.find((c) => c.seededLive && c.derivesCopyFrom === null);
  if (!m) throw new Error("no source market in config/markets (seededLive with derivesCopyFrom null)");
  return m;
}

export function loadProducts(): ProductConfig {
  return ProductConfig.parse(JSON.parse(fs.readFileSync(repoPath("config", "products.json"), "utf8")));
}
