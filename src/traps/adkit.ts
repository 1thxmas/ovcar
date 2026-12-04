import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { flags } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import type { Deps } from "@/http/deps";
import { createDispatcher, type Route } from "@/http/router";
import { sourceMarket } from "@/ingest/vocab";
import { SEED_EPOCH } from "@/seed/world";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { Browser, PROFILES, type Profile } from "./browser";
import { TRAP_CHECKOUT, TRAP_SHOP, type RowWritten, type TimelineEntry, type TrapCtx, type TrapResult } from "./types";

/** Shared plumbing for traps 5–8: deps on a virtual clock, run-unique ad ids, click-and-buy through the real handlers. */
export function trapWorld(ctx: TrapCtx, opts: { start?: Date; extra?: Route[] } = {}) {
  const clock = new VirtualClock(opts.start ?? SEED_EPOCH);
  const deps: Deps = { db: ctx.db, clock, secret: ctx.secret, shopOrigin: TRAP_SHOP, checkoutOrigin: TRAP_CHECKOUT, origin: "synthetic", simRunId: ctx.simRunId };
  const dispatch = createDispatcher(deps, opts.extra ?? []);
  const market = sourceMarket();
  const timeline: TimelineEntry[] = [];
  const rows: RowWritten[] = [];
  const note = (label: string, host?: string) => timeline.push({ t: clock.now().getTime(), label, ...(host ? { host } : {}) });
  return {
    clock,
    deps,
    market,
    /** The source market's generic JF funnel, seeded for every live market. */
    funnel: `${market.pathPrefix.slice(1)}-jf`,
    timeline,
    rows,
    note,
    browser: (profile: Profile["name"] = "chrome-desktop") => new Browser(PROFILES[profile], clock, dispatch),
  };
}
export type TrapWorld = ReturnType<typeof trapWorld>;

/** Numeric, Graph-shaped ids unique to this run (ad_instances.ad_id is a primary key across runs). */
export function runIds(simRunId: string, prefix: string) {
  const base = BigInt(`0x${createHash("sha256").update(`${simRunId}:${prefix}`).digest("hex").slice(0, 12)}`).toString().padStart(15, "0").slice(0, 15);
  return (n: number) => `9${base}${String(n).padStart(2, "0")}`;
}

/** The builder's ad destination with the platform's macros filled in, plus the platform's click ID. */
export function filledDestination(funnel: string, ad: { campaignId: string; adsetId: string; adId: string; name: string }, fbclid: string) {
  return adDestination(TRAP_SHOP, funnel)
    .replace("{{campaign.id}}", ad.campaignId)
    .replace("{{adset.id}}", ad.adsetId)
    .replace("{{ad.id}}", ad.adId)
    .replace("{{ad.name}}", encodeURIComponent(ad.name))
    .replace("{{placement}}", "feed")
    .concat(`&fbclid=${fbclid}`);
}

export interface Bought {
  orderId: string;
  clickId: string | null;
  level: string;
  reason: string;
  landedUrl: string;
}

/** A visitor clicks `url`, lands, and buys one JF pack on the checkout origin with the token from the URL. */
export async function clickAndBuy(w: TrapWorld, url: string, key: string, profile: Profile["name"] = "chrome-desktop"): Promise<Bought> {
  const b = w.browser(profile);
  const before = b.hops.length;
  const { url: landed } = await b.navigate(url);
  for (const h of b.hops.slice(before)) {
    const u = new URL(h.url);
    w.note(`GET ${u.pathname} → ${h.status}`, u.host);
  }
  w.clock.advance(4 * 60_000);
  const token = new URL(landed).searchParams.get(CLICK_TOKEN_PARAM) ?? "";
  const res = await b.request(`${TRAP_CHECKOUT}/api/checkout`, {
    method: "POST",
    body: { m: w.market.pathPrefix.slice(1), p: "JF", pk: 1, ovc: token, key },
  });
  const body = (await res.json()) as { orderId: string; totalMinor: number; currency: string; attribution: { clickId: string | null; level: string; reason: string } };
  w.note(`POST /api/checkout → order ${body.totalMinor} ${body.currency}, ${body.attribution.level} level`, new URL(TRAP_CHECKOUT).host);
  if (body.attribution.clickId) w.rows.push({ table: "clicks", id: body.attribution.clickId, summary: `click via ${new URL(url).pathname}` });
  w.rows.push({ table: "orders", id: body.orderId, summary: `${body.totalMinor} ${body.currency}, attribution ${body.attribution.level}` });
  w.clock.advance(60_000);
  return { orderId: body.orderId, clickId: body.attribution.clickId, level: body.attribution.level, reason: body.attribution.reason, landedUrl: landed };
}

export async function runFlags(ctx: TrapCtx): Promise<TrapResult["flags"]> {
  const rows = await ctx.db.select().from(flags).where(eq(flags.simRunId, ctx.simRunId));
  return rows.map((f) => ({ kind: f.kind, subject: f.subject, detail: f.detail }));
}
