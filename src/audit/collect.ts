import { randomUUID } from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { adInstances, breeds, clicks, landers, markets, orders, products, slotVersions, streams, funnels } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import type { Deps } from "@/http/deps";
import { createDispatcher } from "@/http/router";
import { landerAdName } from "@/landers/adnames";
import { currentPrices } from "@/landers/load";
import { languageOf, lintConfig } from "@/landers/lint";
import { transformRules } from "@/landers/locale";
import { loadMarketConfigs, transformOf, translatesFrom, type MarketConfig } from "@/markets/config";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { Browser, PROFILES } from "@/traps/browser";
import { checkoutHrefs, LEGAL_PAGES } from "./checks";
import type { AuditInput, MarketSnap } from "./types";

export interface AuditEnv {
  secret: string;
  shopOrigin: string;
  checkoutOrigin: string;
}

const snap = (m: typeof markets.$inferSelect): MarketSnap => ({
  code: m.code,
  locale: m.locale,
  currency: m.currency,
  pathPrefix: m.pathPrefix,
  metaPixelId: m.metaPixelId,
  metaDatasetId: m.metaDatasetId,
  klaviyoListId: m.klaviyoListId,
});

/**
 * Residue rules for a market's copy (D18). A derived market: what its locale transform removes (ß on
 * de-CH). A translated market: the letters of its source market's language. Every market: 3+ stopwords
 * of another language.
 */
export function residueRules(cfg: MarketConfig | undefined, locale: string, cfgs: MarketConfig[] = loadMarketConfigs()): AuditInput["residue"] {
  const lang = languageOf(locale);
  const transform = cfg ? transformOf(cfg) : null;
  const from = cfg ? translatesFrom(cfg) : null;
  const fromLocale = from ? cfgs.find((c) => c.code === from)?.locale : undefined;
  const fromLang = fromLocale ? languageOf(fromLocale) : null;
  const patterns = transform ? transformRules(transform).map(([p]) => p) : fromLang && fromLang !== lang ? (lintConfig().letters[fromLang] ?? []) : [];
  return { patterns, foreignWords: Object.entries(lintConfig().stopwords).flatMap(([l, words]) => (l === lang ? [] : words)) };
}

/** The market half of an audit snapshot: the market, the others, residue rules and the ad-name vocabulary. */
export async function marketContext(db: Db, marketCode: string, landerType: string) {
  const allMarkets = await db.select().from(markets);
  const market = allMarkets.find((m) => m.code === marketCode);
  if (!market) throw new Error(`no market ${marketCode}`);
  const cfgs = loadMarketConfigs();
  return {
    market: snap(market),
    otherMarkets: allMarkets.filter((m) => m.code !== market.code).map(snap),
    residue: residueRules(cfgs.find((c) => c.code === market.code), market.locale, cfgs),
    vocab: {
      markets: allMarkets.map((m) => m.code),
      products: (await db.select({ code: products.code }).from(products)).map((p) => p.code),
      types: [...new Set([...cfgs.flatMap((c) => c.launchScope.landerTypes), landerType])],
      breeds: (await db.select({ code: breeds.code }).from(breeds)).map((b) => b.code),
    },
  };
}

/**
 * Gather everything the checks read for one lander. Reads the database and drives the real handlers
 * in-process with a synthetic chrome-desktop browser: ad URL → /go → lander → checkout → mock payment.
 * Every row that run writes is origin=synthetic with its own sim_run_id.
 */
export async function collectAuditInput(db: Db, clock: Clock, env: AuditEnv, landerId: string): Promise<AuditInput> {
  const [lander] = await db.select().from(landers).where(eq(landers.id, landerId));
  if (!lander) throw new Error(`no lander ${landerId}`);
  const allMarkets = await db.select().from(markets);
  const market = allMarkets.find((m) => m.code === lander.marketCode);
  if (!market) throw new Error(`no market ${lander.marketCode}`);
  const now = clock.now();

  const ctx = await marketContext(db, market.code, lander.type);

  const [slot] = await db
    .select({ slug: funnels.slug, slotVersionId: slotVersions.id, slotLanderId: slotVersions.landerId, validTo: slotVersions.validTo })
    .from(slotVersions)
    .innerJoin(streams, eq(streams.id, slotVersions.streamId))
    .innerJoin(funnels, eq(funnels.slug, streams.funnelSlug))
    .where(eq(slotVersions.landerId, lander.id))
    .orderBy(sql`${slotVersions.validTo} IS NULL DESC`, desc(slotVersions.version))
    .limit(1);
  const funnel = slot ? { slug: slot.slug, slotVersionId: slot.slotVersionId, slotLanderId: slot.slotLanderId, slotOpen: slot.validTo === null } : null;

  const plannedName = landerAdName(market.code, lander);
  const breed = lander.breedCode ?? "ALL";
  const ingested = await db
    .select({ name: adInstances.name })
    .from(adInstances)
    .where(and(eq(adInstances.marketCode, market.code), ne(adInstances.origin, "synthetic")));
  const adNames = [
    plannedName,
    ...ingested.map((a) => a.name).filter((n) => {
      const toks = n.split(/\s*[-‐-―−:]\s*/);
      return toks.includes(lander.productCode) && toks.includes(breed);
    }),
  ];

  // The synthetic click-to-order run.
  const deps: Deps = { db, clock, secret: env.secret, shopOrigin: env.shopOrigin, checkoutOrigin: env.checkoutOrigin, origin: "synthetic", simRunId: `audit:${randomUUID()}` };
  const browser = new Browser(PROFILES["chrome-desktop"], clock, createDispatcher(deps));
  let go: AuditInput["go"] = null;
  let token: string | null = null;
  if (funnel) {
    const dest = adDestination(env.shopOrigin, funnel.slug)
      .replace("{{campaign.id}}", "audit")
      .replace("{{adset.id}}", "audit")
      .replace("{{ad.id}}", `audit-${lander.id.slice(0, 8)}`)
      .replace("{{ad.name}}", encodeURIComponent(plannedName))
      .replace("{{placement}}", "audit");
    const res = await browser.request(dest);
    go = { status: res.status, location: res.headers.get("location") };
    if (go.location) token = new URL(go.location, env.shopOrigin).searchParams.get(CLICK_TOKEN_PARAM);
  }
  const page = await browser.request(`${env.shopOrigin}${market.pathPrefix}/${lander.slug}${token ? `?${CLICK_TOKEN_PARAM}=${encodeURIComponent(token)}` : ""}`);
  const html = await page.text();
  const links = checkoutHrefs(html);
  // Hit directly (no funnel), the lander captures the click itself; its own token is the one to carry.
  const clickToken = token ?? (links[0] ? new URL(links[0]).searchParams.get(CLICK_TOKEN_PARAM) || null : null);

  const legal: AuditInput["legal"] = [];
  for (const p of LEGAL_PAGES) legal.push({ page: p, status: (await browser.request(`${env.shopOrigin}${market.pathPrefix}/legal/${p}`)).status });

  let order: AuditInput["order"] = null;
  if (links[0]) {
    const co = new URL(links[0]);
    const q = (k: string) => co.searchParams.get(k);
    const res = await browser.request(`${co.origin}/api/checkout`, {
      method: "POST",
      body: { m: q("m"), p: q("p"), pk: q("pk"), ovc: q(CLICK_TOKEN_PARAM) ?? "", key: `audit-${randomUUID()}` },
    });
    const body = (await res.json()) as { orderId?: string };
    const [o] = body.orderId ? await db.select().from(orders).where(eq(orders.id, body.orderId)) : [];
    if (o) {
      const [c] = o.attributedClickId ? await db.select({ landerId: clicks.landerId }).from(clicks).where(eq(clicks.id, o.attributedClickId)) : [];
      const om = allMarkets.find((m) => m.code === o.marketCode);
      order = {
        marketCode: o.marketCode,
        currency: o.currency,
        attributionReason: o.attributionReason,
        attributionLevel: o.attributionLevel,
        clickLanderId: c?.landerId ?? null,
        // What the CAPI event and the Klaviyo profile would carry for this order.
        capiCurrency: o.currency,
        capiDatasetId: om?.metaDatasetId ?? null,
        klaviyoListId: om?.klaviyoListId ?? null,
      };
    }
  }

  return {
    shopOrigin: env.shopOrigin,
    checkoutOrigin: env.checkoutOrigin,
    market: ctx.market,
    otherMarkets: ctx.otherMarkets,
    lander: { id: lander.id, slug: lander.slug, productCode: lander.productCode, type: lander.type, breedCode: lander.breedCode },
    html,
    clickToken,
    prices: await currentPrices(db, market.code, lander.productCode, now),
    residue: ctx.residue,
    funnel,
    go,
    legal,
    order,
    adNames,
    vocab: ctx.vocab,
  };
}
