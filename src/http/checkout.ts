import { eq } from "drizzle-orm";
import { clicks } from "@/db/schema";
import { OrderInput, placeOrder } from "@/orders/place";
import { drainKlaviyo } from "@/vendors/klaviyo/drain";
import { VISITOR_COOKIE } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { readCookie } from "./cookies";
import type { Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

export { OrderInput, placeOrder, type OrderResult } from "@/orders/place";

/** POST /api/checkout. The visitor cookie only arrives when checkout shares the lander's origin. */
export const handleOrder: Handler = async (req, deps) => {
  const now = deps.clock.now();
  if (deps.origin === "real" && !allow("checkout", clientKey(req, now), now.getTime())) return tooMany();
  const parsed = OrderInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid order" }, { status: 400 });
  const visitorId = verify(deps.secret, "visitor", readCookie(req, VISITOR_COOKIE));
  const r = await placeOrder(deps, parsed.data, visitorId);
  if ("error" in r) return Response.json(r, { status: 422 });
  // A buyer's order carries a profile update: send it now (best effort; the outbox keeps it otherwise).
  if (r.customerStatus) await drainKlaviyo(deps, { simRunId: deps.simRunId }).catch((e: unknown) => console.error("klaviyo drain", e));
  // name the credited ad, as the click recorded it (sub3 ad id, sub4 ad name)
  const [c] = r.attribution.clickId ? await deps.db.select({ adId: clicks.sub3, adName: clicks.sub4 }).from(clicks).where(eq(clicks.id, r.attribution.clickId)) : [];
  return Response.json({ ...r, ad: c?.adId ? c : null });
};
