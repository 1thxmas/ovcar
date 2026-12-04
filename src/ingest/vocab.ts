import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Vocabulary } from "@/domain/adname";
import { loadMarketConfigs, loadProducts, type MarketConfig } from "@/markets/config";

const BreedCodes = z.array(z.object({ code: z.string().regex(/^[A-Z]{3}$/) }));

/** The grammar's vocabulary from config and fixtures: markets, products, lander types, breed codes. */
export function loadVocabulary(cfgs: MarketConfig[] = loadMarketConfigs()): Vocabulary {
  const breeds = BreedCodes.parse(JSON.parse(fs.readFileSync(path.join(process.cwd(), "fixtures", "breeds.json"), "utf8")));
  return {
    markets: cfgs.map((m) => m.code),
    products: loadProducts().map((p) => p.code),
    types: [...new Set(cfgs.flatMap((m) => m.launchScope.landerTypes))],
    breeds: breeds.map((b) => b.code),
  };
}

/** The market every other market derives copy from (derivesCopyFrom null): the breed campaign's home. */
export function sourceMarket(cfgs: MarketConfig[] = loadMarketConfigs()): MarketConfig {
  const m = cfgs.find((c) => c.derivesCopyFrom === null && c.seededLive);
  if (!m) throw new Error("no source market in config/markets");
  return m;
}
