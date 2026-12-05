import type { adInstances, adNameHistory, events } from "@/db/schema";
import { buildAdName, creativeKey, type AdNameParts } from "@/domain/adname";
import { DAY, HOUR } from "@/domain/clock";
import { vatFromGross } from "@/domain/money";
import { Prng } from "@/domain/prng";
import { prngUuid, type ClickRow, type OrderRow } from "./world";

/**
 * The seeded value-mismatch campaign (config/sim.json reportedValueMismatch): a small generic-lander
 * campaign in that market, so the store holds real orders for it and the Meta lens can over-report
 * their value. Store rows follow the same capture shape and attribution rule as the main world; its
 * sim run id is the main run's plus "-lens", so SL1 queries scoped to the main run never see it.
 */
export interface SliceInput {
  at: Date;
  seed: number;
  days: number;
  runId: string;
  campaignId: string;
  market: { code: string; currency: string; vatRateBp: number; shippingMinor: number };
  landerType: string;
  funnel: { slug: string; slotVersionId: string; landerId: string };
  prices: { pack: number; minor: number }[];
}

export interface Slice {
  ads: (typeof adInstances.$inferInsert)[];
  history: (typeof adNameHistory.$inferInsert)[];
  visitors: { id: string; createdAt: Date }[];
  clicks: ClickRow[];
  orders: OrderRow[];
  truth: (typeof events.$inferInsert)[];
}

const digits = (p: Prng, n: number) => Array.from({ length: n }, () => Math.floor(p.next() * 10)).join("");

export function buildValueMismatchSlice(i: SliceInput): Slice {
  const p = new Prng(i.seed);
  const start = i.at.getTime() - i.days * DAY;
  const adsetId = `${i.campaignId.slice(0, 6)}${digits(p, 12)}`;
  const out: Slice = { ads: [], history: [], visitors: [], clicks: [], orders: [], truth: [] };
  const own = { origin: "seed" as const, simRunId: i.runId };
  for (const hook of [1, 2]) {
    const parts: AdNameParts = { market: i.market.code, product: "JF", type: i.landerType, breed: "ALL", script: 201, hook, editor: "MK", version: 1 };
    const name = buildAdName(parts);
    const adId = `${i.campaignId.slice(0, 6)}${digits(p, 12)}`;
    const createdTime = new Date(start - DAY + 9 * HOUR);
    out.ads.push({ adId, campaignId: i.campaignId, adsetId, marketCode: i.market.code, name, creativeKey: creativeKey(parts), parsed: parts, parseStatus: "ok", effectiveStatus: "ACTIVE", createdTime, ...own });
    out.history.push({ adId, name, seenAt: createdTime, ...own });
    for (let day = 0; day < i.days; day++) {
      const n = p.int(4, 8);
      for (let k = 0; k < n; k++) {
        const ts = start + day * DAY + p.int(6 * 60, 23 * 60) * 60_000 + p.int(0, 59_999);
        const visitorId = prngUuid(p);
        out.visitors.push({ id: visitorId, createdAt: new Date(ts) });
        const fbclid = `IwAR${p.id(22)}`;
        const sub5 = p.pick(["feed", "story", "reels"]);
        const click: ClickRow = {
          id: prngUuid(p),
          visitorId,
          ts: new Date(ts),
          marketCode: i.market.code,
          funnelSlug: i.funnel.slug,
          slotVersionId: i.funnel.slotVersionId,
          landerId: i.funnel.landerId,
          fbclid,
          gclid: null,
          gbraid: null,
          wbraid: null,
          ttclid: null,
          msclkid: null,
          utmSource: null,
          utmMedium: null,
          utmCampaign: null,
          utmContent: null,
          utmTerm: null,
          sub1: i.campaignId,
          sub2: adsetId,
          sub3: adId,
          sub4: name,
          sub5,
          fbc: `fb.1.${ts}.${fbclid}`,
          fbp: `fb.1.${ts}.${digits(p, 10)}`,
          landingUrl: `/go/${i.funnel.slug}?sub1=${i.campaignId}&sub2=${adsetId}&sub3=${adId}&sub4=${encodeURIComponent(name)}&sub5=${sub5}&fbclid=${fbclid}`,
          referrerHost: "l.instagram.com",
          uaFamily: "instagram-inapp",
          captureAt: "go",
          ...own,
        };
        out.clicks.push(click);
        if (!p.chance(0.06)) continue;
        const sameSession = p.chance(0.7);
        const orderTs = ts + (sameSession ? p.int(3, 40) * 60_000 : p.int(1, 48) * HOUR);
        if (orderTs >= i.at.getTime()) continue;
        const price = (p.chance(0.75) ? i.prices.find((x) => x.pack === 1) : i.prices.find((x) => x.pack === 3)) ?? i.prices[0];
        if (!price) continue;
        const orderId = prngUuid(p);
        const reason = sameSession ? "click_token" : "visitor_cookie";
        out.orders.push({
          id: orderId,
          marketCode: i.market.code,
          currency: i.market.currency,
          productCode: "JF",
          pack: price.pack,
          subtotalMinor: price.minor,
          discountMinor: 0,
          vatMinor: vatFromGross(price.minor, i.market.vatRateBp).vatMinor,
          shippingMinor: i.market.shippingMinor,
          totalMinor: price.minor + i.market.shippingMinor,
          status: "paid",
          visitorId,
          attributedClickId: click.id,
          attributionReason: reason,
          attributionLevel: "ad",
          eventId: prngUuid(p),
          paymentRef: `sim_${p.id(8)}`,
          createdAt: new Date(orderTs),
          ...own,
        });
        out.truth.push({
          ts: new Date(orderTs),
          type: "truth",
          visitorId,
          payload: { kind: "order_cause", orderId, visitorId, truthAdId: adId, truthClickId: click.id, storeClickId: click.id, storeReason: reason, storeLevel: "ad" },
          ...own,
        });
      }
    }
  }
  return out;
}
