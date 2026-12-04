import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { clicks, events, funnels, landers, markets, orders, slotVersions, streams, visitors } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import type { OrderResult } from "@/http/checkout";
import type { Deps } from "@/http/deps";
import { createDispatcher, type Route } from "@/http/router";
import { currentPrices } from "@/landers/load";
import { GENERIC_SLUG, hash, SEED_EPOCH } from "@/seed/world";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { Browser, PROFILES, type Profile } from "./browser";
import { TRAP_CHECKOUT, TRAP_SHOP, type ArmKind, type ArmResult, type Outcome, type RowWritten, type TimelineEntry, type TrapCtx } from "./types";

/** The seeded generic funnel of the source market (the one every other market derives copy from). */
export interface GenericFunnel {
  funnelSlug: string;
  marketCode: string;
  marketPath: string;
  productCode: string;
  pack: number;
  landerId: string;
  landerPath: string;
}

export async function genericFunnel(db: Db, at: Date): Promise<GenericFunnel> {
  const [row] = await db
    .select({ funnelSlug: funnels.slug, marketCode: markets.code, marketPath: markets.pathPrefix, productCode: landers.productCode, landerId: landers.id })
    .from(funnels)
    .innerJoin(streams, eq(streams.funnelSlug, funnels.slug))
    .innerJoin(slotVersions, and(eq(slotVersions.streamId, streams.id), eq(slotVersions.slotNo, 1), isNull(slotVersions.validTo)))
    .innerJoin(landers, eq(landers.id, slotVersions.landerId))
    .innerJoin(markets, eq(markets.code, funnels.marketCode))
    .where(and(isNull(markets.derivesCopyFrom), eq(landers.slug, GENERIC_SLUG)))
    .limit(1);
  if (!row) throw new Error("the seeded generic funnel is missing; run pnpm db:seed");
  const [price] = await currentPrices(db, row.marketCode, row.productCode, at);
  if (!price) throw new Error(`no price for ${row.productCode} in ${row.marketCode}`);
  return { ...row, pack: price.pack, landerPath: `${row.marketPath}/${GENERIC_SLUG}` };
}

/** One arm of one run: its own virtual clock, synthetic Deps, a traced dispatcher and a timeline. */
export class Arm {
  readonly clock = new VirtualClock(SEED_EPOCH);
  readonly deps: Deps;
  readonly timeline: TimelineEntry[] = [];
  readonly dispatch: (req: Request) => Promise<Response>;
  readonly extraRows: RowWritten[] = [];

  constructor(
    readonly kind: ArmKind,
    ctx: TrapCtx,
    opts: { checkoutOrigin?: string; routes?: (deps: Deps) => Route[] } = {},
  ) {
    this.deps = {
      db: ctx.db,
      clock: this.clock,
      secret: ctx.secret,
      shopOrigin: TRAP_SHOP,
      checkoutOrigin: opts.checkoutOrigin ?? TRAP_CHECKOUT,
      origin: "synthetic",
      simRunId: ctx.simRunId,
    };
    const inner = createDispatcher(this.deps, opts.routes?.(this.deps) ?? []);
    this.dispatch = async (req) => {
      const res = await inner(req);
      const u = new URL(req.url);
      const loc = res.headers.get("location");
      this.log(`${req.method} ${short(u.pathname + u.search)} → ${res.status}${loc ? ` to ${new URL(loc, req.url).pathname}` : ""}`, u.host);
      return res;
    };
  }

  log(label: string, host?: string) {
    this.timeline.push({ t: this.clock.now().getTime(), label, ...(host ? { host } : {}) });
  }

  browser(profile: Profile["name"]) {
    return new Browser(PROFILES[profile], this.clock, this.dispatch);
  }

  advance(ms: number, label: string) {
    this.clock.advance(ms);
    this.log(label);
  }
}

const short = (s: string) => (s.length > 72 ? `${s.slice(0, 71)}…` : s);

/** Rows this run wrote that no earlier arm has claimed yet. Arms run one after the other. */
export async function claimRows(db: Db, simRunId: string, seen: Set<string>): Promise<RowWritten[]> {
  const [vs, cs, os, es] = await Promise.all([
    db.select().from(visitors).where(eq(visitors.simRunId, simRunId)),
    db.select().from(clicks).where(eq(clicks.simRunId, simRunId)),
    db.select().from(orders).where(eq(orders.simRunId, simRunId)),
    db.select().from(events).where(eq(events.simRunId, simRunId)),
  ]);
  const rows: RowWritten[] = [
    ...vs.map((v) => ({ table: "visitors", id: v.id, summary: "visitor" })),
    ...cs.map((c) => ({
      table: "clicks",
      id: c.id,
      summary: `click at ${c.captureAt}: sub3=${c.sub3 ?? "-"} fbclid=${c.fbclid ?? "-"} utm_source=${c.utmSource ?? "-"}`,
    })),
    ...os.map((o) => ({ table: "orders", id: o.id, summary: `order ${o.totalMinor} ${o.currency} minor, attribution ${o.attributionLevel} via ${o.attributionReason}` })),
    ...es.map((e) => ({ table: "events", id: String(e.id), summary: `event ${e.type}` })),
  ];
  const fresh = rows.filter((r) => !seen.has(`${r.table}:${r.id}`));
  for (const r of fresh) seen.add(`${r.table}:${r.id}`);
  return fresh;
}

export async function finishArm(
  arm: Arm,
  seen: Set<string>,
  r: { outcome: Outcome; asExpected: boolean; facts: ArmResult["facts"] },
): Promise<ArmResult> {
  const rows = [...(await claimRows(arm.deps.db, arm.deps.simRunId ?? "", seen)), ...arm.extraRows];
  return { arm: arm.kind, ...r, timeline: arm.timeline, rows };
}

/** Ad IDs the platform fills into the destination's macros. Fixed: the visitor is new every run. */
export const AD = { campaign: "120210000000101", adset: "120210000000201", ad: "120210000000301", placement: "instagram_stories" };

export const adName = (f: GenericFunnel) => `${f.marketCode}: ${f.productCode} - TSL - ALL - S001 - H01 - AB - V1`;

/** The platform's job: fill {{macros}} and append its click ID. */
export function fillMacros(dest: string, f: GenericFunnel, clickId?: { key: string; value: string }): string {
  const filled = dest
    .replace("{{campaign.id}}", AD.campaign)
    .replace("{{adset.id}}", AD.adset)
    .replace("{{ad.id}}", AD.ad)
    .replace("{{ad.name}}", encodeURIComponent(adName(f)))
    .replace("{{placement}}", AD.placement);
  return clickId ? `${filled}${filled.includes("?") ? "&" : "?"}${clickId.key}=${clickId.value}` : filled;
}

/** A platform-looking click ID, unique per run and arm. */
export const fakeFbclid = (simRunId: string, arm: ArmKind) => `IwAR${hash(`${simRunId}:${arm}`)}`;

/** First checkout link on a page, HTML entities undone. */
export function checkoutHref(html: string): string | null {
  const m = /data-checkout href="([^"]+)"/.exec(html);
  return m?.[1]?.replace(/&#38;|&amp;/g, "&") ?? null;
}

/**
 * What src/app/checkout does: read m, p, pk and ovc from the checkout URL and POST them to the order
 * API on the checkout origin. The request goes through the real handler.
 */
export async function payAtCheckout(arm: Arm, browser: Browser, href: string, key: string): Promise<OrderResult> {
  const u = new URL(href);
  arm.log(`open checkout, token in URL: ${u.searchParams.get(CLICK_TOKEN_PARAM) ? "yes" : "no"}`, u.host);
  const res = await browser.request(`${u.origin}/api/checkout`, {
    method: "POST",
    body: { m: u.searchParams.get("m"), p: u.searchParams.get("p"), pk: u.searchParams.get("pk"), ovc: u.searchParams.get(CLICK_TOKEN_PARAM) ?? "", key },
  });
  return orderOutcome(arm, res, u.host);
}

export async function orderOutcome(arm: Arm, res: Response, host: string): Promise<OrderResult> {
  const body = (await res.json()) as OrderResult | { error: string };
  if ("error" in body) throw new Error(`order failed: ${body.error}`);
  arm.log(`order ${body.totalMinor} ${body.currency} minor, attribution ${body.attribution.level} via ${body.attribution.reason}`, host);
  return body;
}

export const outcomeOf = (level: string): Outcome => (level === "ad" ? "attributed_ad" : level === "channel" ? "attributed_channel" : "unattributed");

/** The click an order points at, for facts. */
export async function clickById(db: Db, id: string | null) {
  if (!id) return null;
  const [c] = await db.select().from(clicks).where(eq(clicks.id, id));
  return c ?? null;
}

/** Idempotency key for an arm's order: stable per run, inside the order API's 8..80 limit. */
export const orderKey = (ctx: TrapCtx, trapNo: number, arm: ArmKind) => `trap${trapNo}-${arm}-${hash(ctx.simRunId)}`;
