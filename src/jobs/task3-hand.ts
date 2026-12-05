import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { breeds, funnels, landers, markets, products, slotVersions, streams } from "@/db/schema";
import { LEGAL_PAGES, runChecks } from "@/audit/checks";
import { residueRules } from "@/audit/collect";
import { CHECK_IDS, type AuditInput, type CheckId, type CheckResult, type MarketSnap } from "@/audit/types";
import type { Clock } from "@/domain/clock";
import { env } from "@/env";
import { landerAdName } from "@/landers/adnames";
import { loadLander } from "@/landers/load";
import { renderLander } from "@/landers/render";
import { fixtureTranslationProvider, readGlossary, renderTranslatePrompt, type TranslationProvider } from "@/landers/translate";
import { loadMarketConfigs } from "@/markets/config";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { sign } from "@/tracking/token";
import { task3Configs } from "./task3";

/** Stand-in ids: the cloned page, the visitor's click on it, and the click the copied page carried. Nothing is written. */
const CLONE_LANDER_ID = "00000000-0000-4000-8000-00000000a300";
const VISITOR_CLICK_ID = "00000000-0000-4000-8000-00000000a301";
const PASTED_CLICK_ID = "00000000-0000-4000-8000-00000000a302";

export interface Task3HandPage {
  slug: string;
  breed: string | null;
  failing: CheckResult[];
}

/** One leak: the check that caught it, how many cloned pages have it, and one page's detail. */
export interface Task3HandLeak {
  id: CheckId;
  pages: number;
  example: string;
}

export interface Task3HandResult {
  market: string;
  source: string;
  pages: Task3HandPage[];
  /** Every failing check, in audit order. */
  leaks: Task3HandLeak[];
  failingPages: number;
}

const snapOf = (m: Pick<MarketSnap, keyof MarketSnap>): MarketSnap => ({
  code: m.code,
  locale: m.locale,
  currency: m.currency,
  pathPrefix: m.pathPrefix,
  metaPixelId: m.metaPixelId,
  metaDatasetId: m.metaDatasetId,
  klaviyoListId: m.klaviyoListId,
});

/**
 * Task 3 by hand (brief §8): every source lander in the launch scope, served as it is live, with only
 * its copy blocks swapped for the same translation the fence uses. No market drafted, no funnel, the
 * source ads duplicated. Graded by the same runChecks against the new market's config.
 * Computed, never persisted: it reads the database and the fixtures and writes nothing.
 */
export async function runTask3ByHand(db: Db, clock: Clock, marketCode: string, provider: TranslationProvider = fixtureTranslationProvider): Promise<Task3HandResult> {
  const { target: t, source: s } = task3Configs(marketCode);
  const e = env();
  const shopOrigin = e.SHOP_ORIGIN;
  const checkoutOrigin = e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN;
  const now = clock.now();
  const allMarkets = await db.select().from(markets);
  const others = allMarkets.filter((m) => m.code !== t.code).map(snapOf);
  const market = snapOf(t);
  const glossary = readGlossary(s.locale, t.locale);
  const src = await db
    .select()
    .from(landers)
    .where(and(eq(landers.marketCode, s.code), eq(landers.origin, "seed"), inArray(landers.productCode, t.launchScope.products), inArray(landers.type, t.launchScope.landerTypes)))
    .orderBy(asc(landers.slug));
  const srcFunnels = new Map(
    (
      await db
        .select({ landerId: slotVersions.landerId, slug: funnels.slug })
        .from(slotVersions)
        .innerJoin(streams, eq(streams.id, slotVersions.streamId))
        .innerJoin(funnels, eq(funnels.slug, streams.funnelSlug))
        .where(eq(funnels.marketCode, s.code))
    ).map((r) => [r.landerId, r.slug]),
  );
  const vocab = {
    markets: [...new Set([...allMarkets.map((m) => m.code), t.code])],
    products: (await db.select({ code: products.code }).from(products)).map((p) => p.code),
    types: [...new Set(loadMarketConfigs().flatMap((c) => c.launchScope.landerTypes))],
    breeds: (await db.select({ code: breeds.code }).from(breeds)).map((b) => b.code),
  };
  const pasted = sign(e.APP_SECRET, "click", PASTED_CLICK_ID);
  const visitor = sign(e.APP_SECRET, "click", VISITOR_CLICK_ID);

  const pages: Task3HandPage[] = [];
  for (const l of src) {
    const data = await loadLander(db, s.pathPrefix, l.slug, now);
    if (!data) continue;
    const req = { sourceLocale: s.locale, targetLocale: t.locale, ref: { product: l.productCode, breed: l.breedCode }, blocks: data.copy, glossary };
    const translated = (await provider.translate(renderTranslatePrompt(req), req)) as Record<string, string> | null;
    // The page as saved from the browser: source market chrome, the click it was saved with, the translation pasted in.
    const html = renderLander({ ...data, copy: { ...data.copy, ...(translated ?? {}) } }, { shopOrigin, checkoutOrigin, clickToken: pasted });
    const funnel = srcFunnels.get(l.id);
    const input: AuditInput = {
      shopOrigin,
      checkoutOrigin,
      market,
      otherMarkets: others,
      lander: { id: CLONE_LANDER_ID, slug: l.slug, productCode: l.productCode, type: l.type, breedCode: l.breedCode },
      html,
      clickToken: visitor,
      prices: Object.entries(t.prices[l.productCode] ?? {}).map(([pack, minor]) => ({ pack: Number(pack), minor })),
      residue: residueRules(t, t.locale),
      // No funnel was made by hand; the duplicated source ad still sends its traffic to the source page.
      funnel: null,
      go: funnel ? { status: 302, location: `${shopOrigin}${s.pathPrefix}/${l.slug}?${CLICK_TOKEN_PARAM}=${pasted}` } : null,
      // No market row by hand, so its legal pages answer 404 (as they do before the fence drafts it).
      legal: LEGAL_PAGES.map((page) => ({ page, status: 404 })),
      // What checkout records for the pasted link: the source market's order, dataset and list.
      order: {
        marketCode: data.market.code,
        currency: data.market.currency,
        attributionReason: "click_token",
        attributionLevel: "ad",
        clickLanderId: l.id,
        capiCurrency: data.market.currency,
        capiDatasetId: data.market.metaDatasetId,
        klaviyoListId: data.market.klaviyoListId,
      },
      adNames: [landerAdName(s.code, l)],
      vocab,
    };
    pages.push({ slug: l.slug, breed: l.breedCode, failing: runChecks(input).filter((c) => !c.ok) });
  }
  const leaks = CHECK_IDS.flatMap((id) => {
    const hit = pages.filter((p) => p.failing.some((c) => c.id === id));
    const example = hit[0]?.failing.find((c) => c.id === id);
    return example ? [{ id, pages: hit.length, example: `${hit[0]?.slug}: ${example.detail}` }] : [];
  });
  return { market: t.code, source: s.code, pages, leaks, failingPages: pages.filter((p) => p.failing.length > 0).length };
}
