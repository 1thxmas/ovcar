import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { clicks, events, orders } from "@/db/schema";
import { attribute } from "@/attribution/attribute";
import { vatFromGross, type Currency } from "@/domain/money";
import { currentPrices, marketByPrefix } from "@/landers/load";
import { VISITOR_COOKIE } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { readCookie } from "./cookies";
import type { Deps, Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

export const OrderInput = z.object({
  m: z.string().regex(/^[a-z]{2}$/),
  p: z.string().regex(/^[A-Z]{2}$/),
  pk: z.coerce.number().int().positive(),
  ovc: z.string().max(200).optional().default(""),
  key: z.string().min(8).max(80),
});
export type OrderInput = z.infer<typeof OrderInput>;

export type OrderResult = {
  orderId: string;
  totalMinor: number;
  currency: string;
  attribution: { clickId: string | null; reason: string; level: string };
};

/** Mock payment: the order is paid at once. Idempotent on `key`, so a double submit creates one order. */
export async function placeOrder(deps: Deps, input: OrderInput, visitorId: string | null): Promise<OrderResult | { error: string }> {
  const [existing] = await deps.db.select().from(orders).where(eq(orders.idempotencyKey, input.key));
  if (existing) return toResult(existing);
  const market = await marketByPrefix(deps.db, `/${input.m}`);
  if (!market) return { error: "unknown market" };
  const now = deps.clock.now();
  const price = (await currentPrices(deps.db, market.code, input.p, now)).find((x) => x.pack === input.pk);
  if (!price) return { error: "no price for this product and pack" };
  const a = await attribute(deps, { tokenClickId: verify(deps.secret, "click", input.ovc), visitorId });
  const subtotal = price.minor;
  const { vatMinor } = vatFromGross(subtotal, market.vatRateBp);
  const [row] = await deps.db
    .insert(orders)
    .values({
      marketCode: market.code,
      currency: market.currency as Currency,
      productCode: input.p,
      pack: input.pk,
      subtotalMinor: subtotal,
      discountMinor: 0,
      vatMinor,
      shippingMinor: market.shippingMinor,
      totalMinor: subtotal + market.shippingMinor,
      status: "paid",
      visitorId,
      attributedClickId: a.clickId,
      attributionReason: a.reason,
      attributionLevel: a.level,
      eventId: randomUUID(),
      paymentRef: `mock_${randomUUID().slice(0, 8)}`,
      idempotencyKey: input.key,
      createdAt: now,
      origin: deps.origin,
      simRunId: deps.simRunId,
    })
    .onConflictDoNothing({ target: orders.idempotencyKey })
    .returning();
  if (!row) {
    const [again] = await deps.db.select().from(orders).where(eq(orders.idempotencyKey, input.key));
    return again ? toResult(again) : { error: "order conflict" };
  }
  await deps.db.insert(events).values({
    ts: now,
    type: "order",
    visitorId,
    payload: { orderId: row.id, attribution: a },
    origin: deps.origin,
    simRunId: deps.simRunId,
  });
  return toResult(row);
}

const toResult = (o: typeof orders.$inferSelect): OrderResult => ({
  orderId: o.id,
  totalMinor: o.totalMinor,
  currency: o.currency,
  attribution: { clickId: o.attributedClickId, reason: o.attributionReason, level: o.attributionLevel },
});

/** POST /api/checkout. The visitor cookie only arrives when checkout shares the lander's origin. */
export const handleOrder: Handler = async (req, deps) => {
  const now = deps.clock.now();
  if (deps.origin === "real" && !allow("checkout", clientKey(req, now), now.getTime())) return tooMany();
  const parsed = OrderInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid order" }, { status: 400 });
  const visitorId = verify(deps.secret, "visitor", readCookie(req, VISITOR_COOKIE));
  const r = await placeOrder(deps, parsed.data, visitorId);
  if ("error" in r) return Response.json(r, { status: 422 });
  // name the credited ad, as the click recorded it (sub3 ad id, sub4 ad name)
  const [c] = r.attribution.clickId ? await deps.db.select({ adId: clicks.sub3, adName: clicks.sub4 }).from(clicks).where(eq(clicks.id, r.attribution.clickId)) : [];
  return Response.json({ ...r, ad: c?.adId ? c : null });
};
