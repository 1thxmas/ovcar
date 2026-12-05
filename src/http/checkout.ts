import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { clicks, customers, markets, orders } from "@/db/schema";
import { DAY } from "@/domain/clock";
import { demoBuyer } from "@/orders/buyers";
import { scopeEmail } from "@/task2/scenario";
import { buyerEmail, replayBuyer, task2Market } from "@/task2/world";
import { env } from "@/env";
import { pixelPurchaseParams } from "@/vendors/meta/capi";
import { drainOrderCapi } from "@/vendors/meta/capi-drain";
import { OrderInput, placeOrder } from "@/orders/place";
import { drainKlaviyo } from "@/vendors/klaviyo/drain";
import { VISITOR_COOKIE } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { readCookie } from "./cookies";
import type { Deps, Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

export { OrderInput, placeOrder, type OrderResult } from "@/orders/place";

/**
 * A demo buyer at checkout is a copy scoped to this checkout visit, brought to its fixture state through
 * the real order path the first time the visit names it. Within a visit the buyer keeps its history
 * (Lena pays once with the code, a second try is refused); another visit starts from the fixture again.
 */
async function visitBuyer(deps: Deps, input: { buyer?: string; visit?: string; key: string }): Promise<string | null> {
  const b = input.buyer ? demoBuyer(input.buyer) : undefined;
  if (!b) return null; // placeOrder answers an unknown id
  const scope = `v${createHash("sha256").update(input.visit ?? input.key).digest("hex").slice(0, 12)}`;
  const email = scopeEmail(buyerEmail(b), scope);
  const [c] = await deps.db.select({ id: customers.id }).from(customers).where(eq(customers.emailNorm, email));
  if (!c) {
    const now = deps.clock.now();
    await replayBuyer(deps, await task2Market(deps.db), b, email, new Date(now.getTime() - 60 * DAY), now, scope);
  }
  return email;
}

/** POST /api/checkout. The visitor cookie only arrives when checkout shares the lander's origin. */
export const handleOrder: Handler = async (req, deps) => {
  const now = deps.clock.now();
  if (deps.origin === "real" && !allow("checkout", clientKey(req, now), now.getTime())) return tooMany();
  const parsed = OrderInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid order" }, { status: 400 });
  const visitorId = verify(deps.secret, "visitor", readCookie(req, VISITOR_COOKIE));
  const r = await placeOrder(deps, parsed.data, visitorId, await visitBuyer(deps, parsed.data));
  if ("error" in r) return Response.json(r, { status: 422 });
  // A buyer's order carries a profile update: send it now (best effort; the outbox keeps it otherwise).
  if (r.customerStatus) await drainKlaviyo(deps, { simRunId: deps.simRunId }).catch((e: unknown) => console.error("klaviyo drain", e));
  // The server Purchase goes now; the browser stub sends the same event_id and value to the mock pixel (dedup).
  const [o] = await deps.db.select().from(orders).where(eq(orders.id, r.orderId));
  const [mk] = o ? await deps.db.select().from(markets).where(eq(markets.code, o.marketCode)) : [];
  if (o) await drainOrderCapi(deps, o.eventId).catch((e: unknown) => console.error("capi drain", e));
  const pixel = o && mk && env().META_CAPI_MODE === "mock" ? pixelPurchaseParams(o, mk).toString() : null;
  // name the credited ad, as the click recorded it (sub3 ad id, sub4 ad name)
  const [c] = r.attribution.clickId ? await deps.db.select({ adId: clicks.sub3, adName: clicks.sub4 }).from(clicks).where(eq(clicks.id, r.attribution.clickId)) : [];
  return Response.json({ ...r, ad: c?.adId ? c : null, pixel });
};
