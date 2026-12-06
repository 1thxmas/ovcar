import { and, desc, eq, gte, isNotNull, lte, or } from "drizzle-orm";
import { clicks, events, visitors } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { CLICK_TOKEN_PARAM, PLATFORM_CLICK_IDS, VISITOR_COOKIE } from "@/tracking/params";
import { sign, verify } from "@/tracking/token";
import { readCookie, referrerHost, uaFamily, visitorCookie } from "./cookies";
import type { Deps } from "./deps";

export interface CaptureTarget {
  marketCode: string;
  funnelSlug: string | null;
  slotVersionId: string | null;
  landerId: string | null;
  captureAt: "go" | "lander";
}

export interface Captured {
  visitorId: string;
  clickId: string;
  clickToken: string;
  setCookie: string;
}

/** Find or create the visitor behind the signed HttpOnly cookie. */
export async function resolveVisitor(req: Request, deps: Deps): Promise<{ visitorId: string; setCookie: string }> {
  const fromCookie = verify(deps.secret, "visitor", readCookie(req, VISITOR_COOKIE));
  if (fromCookie) {
    const [row] = await deps.db.select({ id: visitors.id }).from(visitors).where(eq(visitors.id, fromCookie));
    if (row) return { visitorId: row.id, setCookie: cookieFor(deps, row.id) };
  }
  const [row] = await deps.db
    .insert(visitors)
    .values({ origin: deps.origin, simRunId: deps.simRunId, createdAt: deps.clock.now() })
    .returning({ id: visitors.id });
  if (!row) throw new Error("visitor insert returned nothing");
  return { visitorId: row.id, setCookie: cookieFor(deps, row.id) };
}

const cookieFor = (deps: Deps, visitorId: string) =>
  visitorCookie(VISITOR_COOKIE, sign(deps.secret, "visitor", visitorId), deps.shopOrigin.startsWith("https:"));

const UNFILLED_MACRO = /^\{\{.*\}\}$/;

/** Record a click server-side and mint our own click ID, whether or not the platform sent one. */
export async function captureClick(req: Request, deps: Deps, target: CaptureTarget): Promise<Captured> {
  const url = new URL(req.url);
  const q = url.searchParams;
  const now = deps.clock.now();
  const { visitorId, setCookie } = await resolveVisitor(req, deps);
  // An empty value or a macro the platform never filled ("{{ad.id}}") is no value at all.
  const get = (k: string) => {
    const v = q.get(k);
    return v === null || v === "" || UNFILLED_MACRO.test(v) ? null : v;
  };
  const fbclid = get("fbclid");
  const [row] = await deps.db
    .insert(clicks)
    .values({
      visitorId,
      ts: now,
      marketCode: target.marketCode,
      funnelSlug: target.funnelSlug,
      slotVersionId: target.slotVersionId,
      landerId: target.landerId,
      fbclid,
      gclid: get("gclid"),
      gbraid: get("gbraid"),
      wbraid: get("wbraid"),
      ttclid: get("ttclid"),
      msclkid: get("msclkid"),
      utmSource: get("utm_source"),
      utmMedium: get("utm_medium"),
      utmCampaign: get("utm_campaign"),
      utmContent: get("utm_content"),
      utmTerm: get("utm_term"),
      sub1: get("sub1"),
      sub2: get("sub2"),
      sub3: get("sub3"),
      sub4: get("sub4"),
      sub5: get("sub5"),
      fbc: fbclid ? `fb.1.${now.getTime()}.${fbclid}` : null,
      fbp: `fb.1.${now.getTime()}.${1_000_000_000 + (Number.parseInt(visitorId.replace(/-/g, "").slice(0, 8), 16) % 9_000_000_000)}`,
      landingUrl: url.pathname + url.search,
      referrerHost: referrerHost(req),
      uaFamily: uaFamily(req.headers.get("user-agent")),
      captureAt: target.captureAt,
      origin: deps.origin,
      simRunId: deps.simRunId,
    })
    .returning({ id: clicks.id });
  if (!row) throw new Error("click insert returned nothing");
  await deps.db.insert(events).values({
    ts: now,
    type: "click",
    visitorId,
    payload: { clickId: row.id, at: target.captureAt, path: url.pathname, platformClickId: PLATFORM_CLICK_IDS.some((k) => get(k)) },
    origin: deps.origin,
    simRunId: deps.simRunId,
  });
  return { visitorId, clickId: row.id, clickToken: sign(deps.secret, "click", row.id), setCookie };
}

export const clickTokenFrom = (req: Request, deps: Deps) =>
  verify(deps.secret, "click", new URL(req.url).searchParams.get(CLICK_TOKEN_PARAM));

export const ATTRIBUTION_WINDOW_MS = 7 * DAY;

/** Latest paid click of a visitor inside the window: last paid click, 7 days (memory/project_attribution_model.md). */
export async function latestPaidClick(deps: Deps, visitorId: string) {
  const since = new Date(deps.clock.now().getTime() - ATTRIBUTION_WINDOW_MS);
  const [row] = await deps.db
    .select()
    .from(clicks)
    .where(
      and(
        eq(clicks.visitorId, visitorId),
        gte(clicks.ts, since),
        lte(clicks.ts, deps.clock.now()), // as of now: a replay must not see clicks made after the order
        or(
          isNotNull(clicks.sub3),
          isNotNull(clicks.utmSource),
          ...PLATFORM_CLICK_IDS.map((k) => isNotNull(clicks[k])),
        ),
      ),
    )
    .orderBy(desc(clicks.ts))
    .limit(1);
  return row ?? null;
}
