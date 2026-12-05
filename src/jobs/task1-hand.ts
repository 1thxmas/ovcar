import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { markets, products } from "@/db/schema";
import { LEGAL_PAGES, runChecks } from "@/audit/checks";
import { marketContext } from "@/audit/collect";
import type { AuditInput, CheckResult } from "@/audit/types";
import { dropClickToken, stalePrice } from "@/chaos/mutants";
import type { Clock } from "@/domain/clock";
import { formatMoney, type Currency } from "@/domain/money";
import { env } from "@/env";
import { createDispatcher } from "@/http/router";
import { landerAdName } from "@/landers/adnames";
import { breedFunnelSlug, breedLanderSlug, readBreeds, readCopyFixture } from "@/landers/copy";
import { currentPrices, type LanderData } from "@/landers/load";
import { renderLander } from "@/landers/render";
import { sourceMarketConfig } from "@/markets/config";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { sign } from "@/tracking/token";
import { TASK1_PRODUCT, TASK1_TYPE } from "./task1";

/** A stand-in id for the one page everything is cloned from; nothing is written to the database. */
const HAND_LANDER_ID = "00000000-0000-4000-8000-00000000a001";

/** Which clones get which hand defect (deterministic, so the screen tells the same story every run). */
export const handDefects = (i: number) => ({ missingClickId: i % 3 === 1, stalePrice: i % 4 === 2 });
/** Pages a manual price edit forgets (deterministic). */
export const missedByHand = (i: number) => i % 5 === 4;

export interface HandPage {
  breed: string;
  slug: string;
  failing: CheckResult[];
}

export interface HandResult {
  pages: HandPage[];
  /** Pages whose checkout links lost the click ID (checkout_links fails). */
  n: number;
  /** Pages that show a price not on the list (prices fails). */
  m: number;
  failingPages: number;
}

/**
 * The 25 copy-pasted pages: one fenced render of the first breed, cloned by replacing its breed name and
 * slug. Graded on the page only: funnel, redirect, legal pages, order and ad name are given as if done
 * right, so every failure the audit names is a defect of the pasted HTML.
 */
async function handPages(db: Db, clock: Clock): Promise<{ breed: string; input: AuditInput }[]> {
  const cfg = sourceMarketConfig();
  const e = env();
  const shopOrigin = e.SHOP_ORIGIN;
  const checkoutOrigin = e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN;
  const [market] = await db.select().from(markets).where(eq(markets.code, cfg.code));
  const [product] = await db.select().from(products).where(eq(products.code, TASK1_PRODUCT));
  if (!market || !product) throw new Error("source market or product missing; seed first");
  const breeds = readBreeds();
  const base = breeds[0];
  if (!base) throw new Error("no breeds");
  const copy = readCopyFixture(product.code, market.locale)[base.code];
  if (!copy) throw new Error(`no ${product.code} copy for ${base.code}`);
  const now = clock.now();
  const prices = await currentPrices(db, market.code, product.code, now);
  const baseName = base.names[market.locale] ?? base.code;
  const baseSlug = breedLanderSlug(product.name, base.slug);
  const data: LanderData = {
    market: market as LanderData["market"],
    lander: { id: HAND_LANDER_ID, marketCode: market.code, productCode: product.code, type: TASK1_TYPE, breedCode: base.code, slug: baseSlug, sourceLanderId: null, jobId: null, origin: "synthetic", createdAt: now, updatedAt: now },
    product,
    breedName: baseName,
    copy,
    prices,
    alternates: [],
  };
  const clickToken = sign(e.APP_SECRET, "click", HAND_LANDER_ID);
  const html = renderLander(data, { shopOrigin, checkoutOrigin, clickToken });

  const ctx = await marketContext(db, market.code, TASK1_TYPE);
  const dispatch = createDispatcher({ db, clock, secret: e.APP_SECRET, shopOrigin, checkoutOrigin, origin: "synthetic" });
  const legal: AuditInput["legal"] = [];
  for (const p of LEGAL_PAGES) legal.push({ page: p, status: (await dispatch(new Request(`${shopOrigin}${market.pathPrefix}/legal/${p}`))).status });

  return breeds.map((b) => {
    const slug = breedLanderSlug(product.name, b.slug);
    const input: AuditInput = {
      shopOrigin,
      checkoutOrigin,
      market: ctx.market,
      otherMarkets: ctx.otherMarkets,
      lander: { id: HAND_LANDER_ID, slug, productCode: product.code, type: TASK1_TYPE, breedCode: b.code },
      html: html.split(baseName).join(b.names[market.locale] ?? b.code).split(baseSlug).join(slug),
      clickToken,
      prices,
      residue: ctx.residue,
      funnel: { slug: breedFunnelSlug(market.pathPrefix, product.code, b.slug), slotVersionId: "by-hand", slotLanderId: HAND_LANDER_ID, slotOpen: true },
      go: { status: 302, location: `${shopOrigin}${market.pathPrefix}/${slug}?${CLICK_TOKEN_PARAM}=${clickToken}` },
      legal,
      order: {
        marketCode: market.code,
        currency: market.currency,
        attributionReason: "click_token",
        attributionLevel: "ad",
        clickLanderId: HAND_LANDER_ID,
        capiCurrency: market.currency,
        capiDatasetId: market.metaDatasetId,
        klaviyoListId: market.klaviyoListId,
      },
      adNames: [landerAdName(market.code, { productCode: product.code, type: TASK1_TYPE, breedCode: b.code })],
      vocab: ctx.vocab,
    };
    return { breed: b.code, input };
  });
}

const failingOf = (input: AuditInput) => runChecks(input).filter((c) => !c.ok);

/**
 * Task 1 by hand (brief §8): 25 cloned pages with hand defects injected by the same chaos mutants the
 * audit is proven against, run through the same runChecks. Computed, never persisted.
 */
export async function runTask1ByHand(db: Db, clock: Clock): Promise<HandResult> {
  const pages = (await handPages(db, clock)).map(({ breed, input }, i) => {
    const d = handDefects(i);
    let x = input;
    if (d.missingClickId) x = dropClickToken(x);
    if (d.stalePrice) x = stalePrice(x);
    return { breed, slug: input.lander.slug, failing: failingOf(x) };
  });
  const has = (p: HandPage, id: string) => p.failing.some((c) => c.id === id);
  return {
    pages,
    n: pages.filter((p) => has(p, "checkout_links")).length,
    m: pages.filter((p) => has(p, "prices")).length,
    failingPages: pages.filter((p) => p.failing.length > 0).length,
  };
}

export interface HandPriceEditResult {
  pages: number;
  edited: number;
  /** Pages that still show the old price after the manual edit, as the prices check counts them. */
  stillOld: number;
  oldMinor: number;
  newMinor: number;
}

/**
 * The same price change by hand: find-and-replace the old price on each of the 25 pasted pages, page by
 * page, and forget some. Then the prices check against the new list counts what still shows the old one.
 */
export async function byHandPriceEdit(db: Db, clock: Clock, opts: { newMinor?: number } = {}): Promise<HandPriceEditResult> {
  const pages = await handPages(db, clock);
  const first = pages[0]?.input;
  const p1 = first?.prices[0];
  if (!first || !p1) throw new Error("no hand pages");
  const newMinor = opts.newMinor ?? Math.round((p1.minor * 11) / 100) * 10;
  const fmt = (minor: number) => formatMoney(minor, first.market.currency as Currency, first.market.locale);
  const [oldText, newText] = [fmt(p1.minor), fmt(newMinor)];
  const newPrices = first.prices.map((p) => (p.pack === p1.pack ? { ...p, minor: newMinor } : p));
  let edited = 0;
  const results = pages.map(({ input }, i) => {
    const html = missedByHand(i) ? input.html : (edited++, input.html.split(oldText).join(newText));
    return failingOf({ ...input, html, prices: newPrices });
  });
  return { pages: pages.length, edited, stillOld: results.filter((f) => f.some((c) => c.id === "prices")).length, oldMinor: p1.minor, newMinor };
}
