import type { clicks, orders } from "@/db/schema";
import { levelOf, type AttributionLevel, type AttributionReason } from "@/attribution/attribute";
import { buildAdName } from "@/domain/adname";
import { DAY, HOUR } from "@/domain/clock";
import { vatFromGross } from "@/domain/money";
import { Prng } from "@/domain/prng";
import type { InsightsWireRow } from "@/ingest/insights";

/**
 * One seeded world, pure and in memory: the JF breed campaign in the source market for N days.
 * Causal truth first (which ad's click made someone buy), then the store lens (what our capture and
 * last-paid-click-7-days attribution would record, with realistic loss). simulate() writes it.
 */
export interface WorldBreed {
  code: string;
  slug: string;
  funnelSlug: string;
  streamId: string;
  slotVersionId: string;
  landerId: string;
  landerSlug: string;
}

export interface WorldInput {
  at: Date;
  seed: number;
  days: number;
  market: { code: string; pathPrefix: string; currency: string; vatRateBp: number; shippingMinor: number };
  landerType: string;
  breeds: WorldBreed[];
  /** Lander the swapped slot points at from day 12 (a different lander), if any. */
  swapTo: { landerId: string; landerSlug: string } | null;
  prices: { pack: number; minor: number }[];
}

export type ClickRow = typeof clicks.$inferSelect;
export type OrderRow = typeof orders.$inferInsert;

export interface SimAd {
  adId: string;
  adsetId: string;
  breed: string;
  /** Name per day index (a rename changes it mid-flight). */
  nameOn: (day: number) => string;
  createdTime: Date;
  /** Clicks multiplier; 0 means it never delivers. */
  pull: number;
}

export interface TruthRow {
  orderId: string;
  visitorId: string;
  ts: Date;
  truthAdId: string;
  truthClickId: string;
  storeClickId: string | null;
  storeReason: AttributionReason;
  storeLevel: AttributionLevel;
}

export interface World {
  runId: string;
  campaignId: string;
  ads: SimAd[];
  insights: InsightsWireRow[];
  visitors: { id: string; createdAt: Date }[];
  clicks: ClickRow[];
  orders: OrderRow[];
  truth: TruthRow[];
  defects: {
    enDashAdId: string | null;
    renamedAdId: string | null;
    zeroSpendAdId: string | null;
    swap: { streamId: string; fromSlotVersionId: string; newSlotVersionId: string; landerId: string; validFrom: Date; breed: string } | null;
  };
}

export const simRunIdFor = (seed: number) => `sim-${seed}`;

/** A v4-shaped UUID from the seeded PRNG, so row ids are part of the deterministic world. */
export function prngUuid(p: Prng): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(p.next() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${"89ab"[Math.floor(p.next() * 4)]}${hex(3)}-${hex(12)}`;
}

const digits = (p: Prng, n: number) => Array.from({ length: n }, () => Math.floor(p.next() * 10)).join("");
/** Vendor decimal string from integer minor units (the Graph API sends spend this way). */
export const decimalString = (minor: number) => `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

const UA = [
  { family: "instagram-inapp", ref: "l.instagram.com", inApp: true, w: 0.55 },
  { family: "facebook-inapp", ref: "m.facebook.com", inApp: true, w: 0.15 },
  { family: "chrome", ref: "l.facebook.com", inApp: false, w: 0.15 },
  { family: "safari", ref: "l.facebook.com", inApp: false, w: 0.15 },
] as const;
const EDITORS = ["AB", "MK", "LS"] as const;

export function buildWorld(input: WorldInput): World {
  const p = new Prng(input.seed);
  const runId = simRunIdFor(input.seed);
  const start = input.at.getTime() - input.days * DAY;
  const campaignId = `1202${digits(p, 14)}`;
  const mkt = input.market;
  const breeds = input.breeds;
  const ads: SimAd[] = [];
  const quality = new Map<string, number>();

  // ---- ads: two per breed, names built by the grammar ----
  for (const [i, b] of breeds.entries()) {
    const adsetId = `1202${digits(p, 14)}`;
    const weight = 0.4 + p.next() * 1.2;
    quality.set(b.code, 0.7 + p.next() * 0.6);
    const editor = p.pick(EDITORS);
    for (const hook of [1, 2]) {
      const parts = { market: mkt.code, product: "JF", type: input.landerType, breed: b.code, script: 100 + i, hook, editor, version: 1 };
      const name = buildAdName(parts);
      ads.push({
        adId: `1202${digits(p, 14)}`,
        adsetId,
        breed: b.code,
        nameOn: () => name,
        createdTime: new Date(start - DAY + p.int(0, 12) * HOUR),
        pull: weight * (hook === 1 ? 1 : 0.6 + p.next() * 0.6),
      });
    }
  }

  // ---- seeded defects ----
  const defects: World["defects"] = { enDashAdId: null, renamedAdId: null, zeroSpendAdId: null, swap: null };
  const firstAdOf = (bi: number, h = 0) => ads[bi * 2 + h];
  const dashAd = firstAdOf(1);
  if (dashAd) {
    const name = dashAd.nameOn(0).replace(" - ", " – "); // typed in a spreadsheet: one en dash
    dashAd.nameOn = () => name;
    defects.enDashAdId = dashAd.adId;
  }
  const renamed = firstAdOf(0, 1);
  if (renamed) {
    const before = renamed.nameOn(0);
    const after = before.replace(/ - V1$/, " - V2");
    renamed.nameOn = (day) => (day < 8 ? before : after);
    defects.renamedAdId = renamed.adId;
  }
  const silentBreed = breeds[2];
  if (silentBreed) {
    const sibling = firstAdOf(2)!;
    const name = buildAdName({ market: mkt.code, product: "JF", type: input.landerType, breed: silentBreed.code, script: 102, hook: 3, editor: "AB", version: 1 });
    const ad: SimAd = { adId: `1202${digits(p, 14)}`, adsetId: sibling.adsetId, breed: silentBreed.code, nameOn: () => name, createdTime: new Date(input.at.getTime() - 5 * DAY + 3 * HOUR), pull: 0 };
    ads.push(ad);
    defects.zeroSpendAdId = ad.adId;
  }
  const swapBreed = breeds[3];
  const swapDay = 11; // day 12 of 21
  if (swapBreed && input.swapTo) {
    defects.swap = {
      streamId: swapBreed.streamId,
      fromSlotVersionId: swapBreed.slotVersionId,
      newSlotVersionId: prngUuid(p),
      landerId: input.swapTo.landerId,
      validFrom: new Date(start + swapDay * DAY),
      breed: swapBreed.code,
    };
  }

  // ---- traffic: clicks with truth, then the store lens ----
  const byBreed = new Map(breeds.map((b) => [b.code, b]));
  const visitors: World["visitors"] = [];
  const clickRows: ClickRow[] = [];
  const clicksOf = new Map<string, ClickRow[]>();
  const pool = new Map<string, { id: string; day: number; inApp: boolean }[]>();
  interface Intent { click: ClickRow; adId: string; ts: number; sameSession: boolean; inApp: boolean }
  const intents: Intent[] = [];
  const insights: InsightsWireRow[] = [];

  for (let day = 0; day < input.days; day++) {
    const dayStart = start + day * DAY;
    for (const ad of ads) {
      if (ad.createdTime.getTime() > dayStart + DAY) continue;
      const b = byBreed.get(ad.breed)!;
      const swapped = defects.swap && defects.swap.breed === ad.breed && day >= swapDay;
      const slotVersionId = swapped ? defects.swap!.newSlotVersionId : b.slotVersionId;
      const lander = swapped ? input.swapTo! : { landerId: b.landerId, landerSlug: b.landerSlug };
      const n = ad.pull === 0 ? 0 : Math.max(0, Math.round(5 * ad.pull * (0.7 + p.next() * 0.6)));
      const name = ad.nameOn(day);
      insightsRow(ad, day, n);
      for (let k = 0; k < n; k++) {
        const ts = dayStart + p.int(6 * 60, 23 * 60) * 60_000 + p.int(0, 59_999);
        if (ts >= input.at.getTime()) continue;
        const ua = pickWeighted(p, UA);
        const breedPool = pool.get(ad.breed) ?? [];
        const recent = breedPool.filter((v) => v.day >= day - 3 && v.day < day);
        let visitorId: string;
        if (recent.length && p.chance(0.12)) visitorId = p.pick(recent).id;
        else {
          visitorId = prngUuid(p);
          visitors.push({ id: visitorId, createdAt: new Date(ts) });
          breedPool.push({ id: visitorId, day, inApp: ua.inApp });
          pool.set(ad.breed, breedPool);
        }
        const lens = p.next();
        const utmOnly = lens < 0.08; // destination pasted by hand: no /go, no sub*, no fbclid
        const noFbclid = !utmOnly && lens < 0.2; // platform did not append fbclid
        const fbclid = utmOnly || noFbclid ? null : `IwAR${p.id(22)}`;
        const subs = utmOnly ? null : { sub1: campaignId, sub2: ad.adsetId, sub3: ad.adId, sub4: name, sub5: p.pick(["feed", "story", "reels"]) };
        const q = utmOnly
          ? `utm_source=facebook&utm_medium=paid_social&utm_campaign=jf-rassen`
          : `sub1=${subs!.sub1}&sub2=${subs!.sub2}&sub3=${subs!.sub3}&sub4=${encodeURIComponent(name)}&sub5=${subs!.sub5}${fbclid ? `&fbclid=${fbclid}` : ""}`;
        const click: ClickRow = {
          id: prngUuid(p),
          visitorId,
          ts: new Date(ts),
          marketCode: mkt.code,
          funnelSlug: utmOnly ? null : b.funnelSlug,
          slotVersionId: utmOnly ? null : slotVersionId,
          landerId: lander.landerId,
          fbclid,
          gclid: null,
          gbraid: null,
          wbraid: null,
          ttclid: null,
          msclkid: null,
          utmSource: utmOnly ? "facebook" : null,
          utmMedium: utmOnly ? "paid_social" : null,
          utmCampaign: utmOnly ? "jf-rassen" : null,
          utmContent: null,
          utmTerm: null,
          sub1: subs?.sub1 ?? null,
          sub2: subs?.sub2 ?? null,
          sub3: subs?.sub3 ?? null,
          sub4: subs?.sub4 ?? null,
          sub5: subs?.sub5 ?? null,
          fbc: fbclid ? `fb.1.${ts}.${fbclid}` : null,
          fbp: `fb.1.${ts}.${digits(p, 10)}`,
          landingUrl: utmOnly ? `${mkt.pathPrefix}/${lander.landerSlug}?${q}` : `/go/${b.funnelSlug}?${q}`,
          referrerHost: ua.ref,
          uaFamily: ua.family,
          captureAt: utmOnly ? "lander" : "go",
          origin: "seed",
          simRunId: runId,
        };
        clickRows.push(click);
        clicksOf.set(visitorId, [...(clicksOf.get(visitorId) ?? []), click]);
        // Causal truth: this click convinces with a probability set by the breed's lander, halved on the swapped lander.
        const conv = 0.035 * (quality.get(ad.breed) ?? 1) * (swapped ? 0.5 : 1);
        if (p.chance(conv)) {
          const sameSession = p.chance(0.6);
          const delay = sameSession ? p.int(3, 40) * 60_000 : p.int(1, 120) * HOUR;
          intents.push({ click, adId: ad.adId, ts: ts + delay, sameSession, inApp: ua.inApp });
        }
      }
    }
  }

  // ---- orders: the store lens attributes by the same rule as src/attribution ----
  const orderRows: OrderRow[] = [];
  const truth: TruthRow[] = [];
  for (const it of intents.sort((a, b) => a.ts - b.ts)) {
    if (it.ts >= input.at.getTime()) continue;
    let visitorId = it.click.visitorId;
    let store: { clickId: string | null; reason: AttributionReason; level: AttributionLevel };
    if (it.sameSession) {
      store = { clickId: it.click.id, reason: "click_token", level: levelOf(it.click) };
    } else if (it.inApp && p.chance(0.5)) {
      // In-app browser hands off to the system browser later: cookie gone, no token, new visitor.
      visitorId = prngUuid(p);
      visitors.push({ id: visitorId, createdAt: new Date(it.ts) });
      store = { clickId: null, reason: "none", level: "none" };
    } else {
      const last = (clicksOf.get(visitorId) ?? [])
        .filter((c) => c.ts.getTime() <= it.ts && it.ts - c.ts.getTime() <= 7 * DAY && isPaid(c))
        .sort((a, b) => b.ts.getTime() - a.ts.getTime())[0];
      store = last ? { clickId: last.id, reason: "visitor_cookie", level: levelOf(last) } : { clickId: null, reason: "none", level: "none" };
    }
    const pack = p.chance(0.75) ? 1 : 3;
    const price = input.prices.find((x) => x.pack === pack) ?? input.prices[0];
    if (!price) continue;
    const { vatMinor } = vatFromGross(price.minor, mkt.vatRateBp);
    const orderId = prngUuid(p);
    orderRows.push({
      id: orderId,
      marketCode: mkt.code,
      currency: mkt.currency,
      productCode: "JF",
      pack: price.pack,
      subtotalMinor: price.minor,
      discountMinor: 0,
      vatMinor,
      shippingMinor: mkt.shippingMinor,
      totalMinor: price.minor + mkt.shippingMinor,
      status: "paid",
      visitorId,
      attributedClickId: store.clickId,
      attributionReason: store.reason,
      attributionLevel: store.level,
      eventId: prngUuid(p),
      paymentRef: `sim_${p.id(8)}`,
      createdAt: new Date(it.ts),
      origin: "seed",
      simRunId: runId,
    });
    truth.push({ orderId, visitorId, ts: new Date(it.ts), truthAdId: it.adId, truthClickId: it.click.id, storeClickId: store.clickId, storeReason: store.reason, storeLevel: store.level });
  }

  // ---- platform rows for the minimal ingest (one per ad per day) ----
  function insightsRow(ad: SimAd, day: number, clicksN: number) {
    const date = new Date(start + day * DAY);
    if (ad.createdTime.getTime() > date.getTime() + DAY) return;
    const spendMinor = ad.pull === 0 ? 0 : clicksN * p.int(55, 115);
    insights.push({
      ad_id: ad.adId,
      ad_name: ad.nameOn(day),
      adset_id: ad.adsetId,
      campaign_id: campaignId,
      effective_status: "ACTIVE",
      created_time: ad.createdTime.toISOString().replace(/\.\d{3}Z$/, "+0000"),
      spend: decimalString(spendMinor),
      date_start: isoDay(date),
      impressions: String(ad.pull === 0 ? 0 : clicksN * p.int(60, 110)),
      adset_effective_status: "ACTIVE",
    });
  }

  return { runId, campaignId, ads, insights, visitors, clicks: clickRows, orders: orderRows, truth, defects };
}

const isPaid = (c: ClickRow) => Boolean(c.sub3 || c.fbclid || c.gclid || c.gbraid || c.wbraid || c.utmSource);

function pickWeighted<T extends { w: number }>(p: Prng, xs: readonly T[]): T {
  let r = p.next();
  for (const x of xs) if ((r -= x.w) < 0) return x;
  return xs[xs.length - 1]!;
}
