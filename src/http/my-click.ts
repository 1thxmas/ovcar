import { and, desc, eq, gte, inArray, or } from "drizzle-orm";
import { clicks, events, orders } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { PLATFORM_CLICK_IDS, VISITOR_COOKIE } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { readCookie } from "./cookies";
import type { Handler } from "./deps";

export interface MyClick {
  hops: string[];
  referrerHost: string | null;
  uaFamily: string | null;
  platformClickId: string | null;
  at: string;
  order: { level: string; reason: string } | null;
}

const json = (body: unknown) => Response.json(body, { headers: { "cache-control": "no-store" } });

/** "Tvoj klik": the visitor's own latest real click, read through the signed cookie only. Nothing is written. */
export const handleMyClick: Handler = async (req, deps) => {
  const visitorId = verify(deps.secret, "visitor", readCookie(req, VISITOR_COOKIE));
  if (!visitorId) return json({ click: null });
  const since = new Date(deps.clock.now().getTime() - 30 * DAY);
  const mine = and(eq(clicks.visitorId, visitorId), eq(clicks.origin, "real"), gte(clicks.ts, since));
  const [c] = await deps.db.select().from(clicks).where(mine).orderBy(desc(clicks.ts)).limit(1);
  if (!c) return json({ click: null });
  const hopRows = await deps.db
    .select({ type: events.type, payload: events.payload })
    .from(events)
    .where(and(eq(events.visitorId, visitorId), inArray(events.type, ["hop", "click"]), gte(events.ts, new Date(c.ts.getTime() - 60_000))))
    .orderBy(events.ts)
    .limit(8);
  const hops = hopRows.map((h) => {
    const p = h.payload as { from?: string; path?: string };
    return (h.type === "hop" ? p.from : p.path) ?? "?";
  });
  const pid = PLATFORM_CLICK_IDS.find((k) => c[k as keyof typeof c]) ?? null;
  // Checkout on a second origin never sees the visitor cookie, so the order is found through this
  // visitor's clicks as well as through the cookie.
  const mineIds = (await deps.db.select({ id: clicks.id }).from(clicks).where(mine)).map((r) => r.id);
  const [o] = await deps.db
    .select({ level: orders.attributionLevel, reason: orders.attributionReason })
    .from(orders)
    .where(and(eq(orders.origin, "real"), or(eq(orders.visitorId, visitorId), inArray(orders.attributedClickId, mineIds))))
    .orderBy(desc(orders.createdAt))
    .limit(1);
  const click: MyClick = { hops, referrerHost: c.referrerHost, uaFamily: c.uaFamily, platformClickId: pid, at: c.ts.toISOString(), order: o ?? null };
  return json({ click });
};
