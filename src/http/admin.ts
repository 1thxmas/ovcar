import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { clicks, orders } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { env } from "@/env";
import { PLATFORM_CLICK_IDS } from "@/tracking/params";
import { readCookie } from "./cookies";
import type { Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

export const ADMIN_COOKIE = "ovc_admin";

/** The cookie holds a MAC of the token, never the token itself. */
const adminMac = (secret: string, token: string) => createHmac("sha256", secret).update(`admin:${token}`).digest("base64url");

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** True when ADMIN_TOKEN is set and the request's cookie was minted from it. */
export function isAdmin(cookieValue: string | null | undefined): boolean {
  const { ADMIN_TOKEN, APP_SECRET } = env();
  return !!ADMIN_TOKEN && !!cookieValue && same(cookieValue, adminMac(APP_SECRET, ADMIN_TOKEN));
}

/** POST /api/admin/login (form field `token`). Without ADMIN_TOKEN configured there is no admin at all. */
export const handleAdminLogin: Handler = async (req, deps) => {
  const now = deps.clock.now();
  if (!allow("admin", clientKey(req, now), now.getTime(), 5)) return tooMany();
  const { ADMIN_TOKEN } = env();
  const form = await req.formData().catch(() => null);
  const given = String(form?.get("token") ?? "");
  const ok = !!ADMIN_TOKEN && same(given, ADMIN_TOKEN);
  const secure = new URL(req.url).protocol === "https:";
  const headers = new Headers({ location: ok ? "/obiski" : "/obiski?napaka=1" });
  if (ok) headers.set("set-cookie", [`${ADMIN_COOKIE}=${adminMac(deps.secret, ADMIN_TOKEN)}`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=43200", secure ? "Secure" : ""].filter(Boolean).join("; "));
  return new Response(null, { status: 303, headers });
};

export const isAdminRequest = (req: Request) => isAdmin(readCookie(req, ADMIN_COOKIE));

export interface Visit {
  at: Date;
  funnel: string | null;
  referrerHost: string | null;
  uaFamily: string | null;
  platformClickId: string | null;
  order: string | null;
}

/** Real visits of the last 30 days, newest first. Only what the "Tvoj klik" card says is kept. */
export async function listVisits(db: Db, now: Date, limit = 100): Promise<Visit[]> {
  const rows = await db
    .select()
    .from(clicks)
    .where(and(eq(clicks.origin, "real"), gte(clicks.ts, new Date(now.getTime() - 30 * DAY))))
    .orderBy(desc(clicks.ts))
    .limit(limit);
  const ids = rows.map((r) => r.id);
  const paid = ids.length
    ? await db.select({ click: orders.attributedClickId, level: orders.attributionLevel }).from(orders).where(and(eq(orders.origin, "real"), inArray(orders.attributedClickId, ids)))
    : [];
  return rows.map((c) => ({
    at: c.ts,
    funnel: c.funnelSlug,
    referrerHost: c.referrerHost,
    uaFamily: c.uaFamily,
    platformClickId: PLATFORM_CLICK_IDS.find((k) => c[k as keyof typeof c]) ?? null,
    order: paid.find((o) => o.click === c.id)?.level ?? null,
  }));
}
