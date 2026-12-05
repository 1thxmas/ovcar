import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { carts, couponAttempts, coupons, customers, events, orders } from "@/db/schema";
import { attribute, type Attribution } from "@/attribution/attribute";
import { vatFromGross, type Currency } from "@/domain/money";
import type { Deps } from "@/http/deps";
import { currentPrices, marketByPrefix } from "@/landers/load";
import { verify } from "@/tracking/token";
import { demoBuyer } from "./buyers";
import { evaluateCoupon, statusFor, type CouponOutcome } from "./coupon";
import { normEmail } from "./email";
import { onOrderPaid } from "./paid";

const emptyToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);

export const OrderInput = z.object({
  m: z.string().regex(/^[a-z]{2}$/),
  p: z.string().regex(/^[A-Z]{2}$/),
  pk: z.coerce.number().int().positive(),
  ovc: z.string().max(200).optional().default(""),
  key: z.string().min(8).max(80),
  /** A fixed demo buyer by id (fixtures/task2/buyers.json); never a typed email (PLAN D6). */
  buyer: z.preprocess(emptyToUndefined, z.string().regex(/^[a-z]{1,24}$/).optional()),
  coupon: z.preprocess(emptyToUndefined, z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,24}$/).optional()),
  /** The checkout visit: a demo buyer is a fresh copy per visit, so one visitor never uses up another's buyer. */
  visit: z.string().regex(/^[A-Za-z0-9:-]{8,80}$/).optional(),
});
export type OrderInput = z.input<typeof OrderInput>;

export type OrderResult = {
  orderId: string;
  totalMinor: number;
  discountMinor: number;
  currency: string;
  attribution: { clickId: string | null; reason: string; level: string };
  coupon: CouponOutcome | null;
  customerStatus: string | null;
  /** True when this key already had an order: the answer is that order, already paid, nothing new was written. */
  replayed?: true;
};
export type OrderRejected = { error: "coupon_rejected"; coupon: CouponOutcome; customerStatus: string | null };
export type OrderError = { error: string };

/** Code stored on an attempt whose code is not a coupon: the visitor's text is never kept (PLAN D6). */
export const UNKNOWN_CODE = "?";

class Replay extends Error {}

/**
 * Mock payment: the order is paid at once. One transaction holds the customer lock, the cart, the coupon
 * decision and its attempt row, the order, the customer update and the outbox rows, so a coupon is
 * checked against the status the order itself changes, and a double redemption cannot both pass.
 * Idempotent on `key`: a double submit creates one order.
 */
export async function placeOrder(
  deps: Deps,
  raw: OrderInput,
  visitorId: string | null,
  emailNorm: string | null = null,
): Promise<OrderResult | OrderRejected | OrderError> {
  const input = OrderInput.parse(raw);
  const [existing] = await deps.db.select().from(orders).where(eq(orders.idempotencyKey, input.key));
  if (existing) return { ...toResult(existing), replayed: true };
  const market = await marketByPrefix(deps.db, `/${input.m}`);
  if (!market) return { error: "unknown market" };
  // A draft market (Task 3 before its audit passes) takes only synthetic orders, never a visitor's.
  if (market.status !== "live" && deps.origin === "real") return { error: "market not live" };
  const now = deps.clock.now();
  const price = (await currentPrices(deps.db, market.code, input.p, now)).find((x) => x.pack === input.pk);
  if (!price) return { error: "no price for this product and pack" };
  let email = emailNorm;
  if (!email && input.buyer) {
    const b = demoBuyer(input.buyer);
    if (!b) return { error: "unknown buyer" };
    email = normEmail(b.email);
  }
  const a = await attribute(deps, { tokenClickId: verify(deps.secret, "click", input.ovc), visitorId, marketCode: market.code });
  const subtotal = price.minor;
  const tag = { origin: deps.origin, simRunId: deps.simRunId };

  try {
    return await deps.db.transaction(async (tx) => {
      let customer: typeof customers.$inferSelect | undefined;
      if (email) {
        await tx.insert(customers).values({ emailNorm: email, origin: deps.origin }).onConflictDoNothing({ target: customers.emailNorm });
        // Row lock: a second order for the same email waits here and then sees this one's status.
        [customer] = await tx.select().from(customers).where(eq(customers.emailNorm, email)).for("update");
        // A double submit waited on that lock: once the first one committed, its order is the answer.
        const [done] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.idempotencyKey, input.key));
        if (done) throw new Replay();
      }
      const [cart] = await tx
        .insert(carts)
        .values({ marketCode: market.code, productCode: input.p, pack: input.pk, emailNorm: email, coupon: input.coupon ?? null, createdAt: now, ...tag })
        .returning({ id: carts.id });
      let coupon: CouponOutcome | null = null;
      let couponCode: string | null = null;
      if (input.coupon) {
        const [c] = await tx.select().from(coupons).where(eq(coupons.code, input.coupon));
        couponCode = c?.code ?? UNKNOWN_CODE;
        coupon = evaluateCoupon(c, customer ?? null, subtotal, now);
        if (!coupon.accepted) {
          await tx.insert(couponAttempts).values(attemptRow(couponCode, email, customer?.status ?? null, coupon, market.currency, cart?.id ?? null, null, now, tag));
          return { error: "coupon_rejected", coupon, customerStatus: customer?.status ?? null } satisfies OrderRejected;
        }
      }
      const discount = coupon?.discountMinor ?? 0;
      const { vatMinor } = vatFromGross(subtotal - discount, market.vatRateBp);
      const [row] = await tx
        .insert(orders)
        .values({
          marketCode: market.code,
          currency: market.currency as Currency,
          productCode: input.p,
          pack: input.pk,
          subtotalMinor: subtotal,
          discountMinor: discount,
          vatMinor,
          shippingMinor: market.shippingMinor,
          totalMinor: subtotal - discount + market.shippingMinor,
          coupon: coupon ? couponCode : null,
          status: "paid",
          customerId: customer?.id ?? null,
          visitorId,
          attributedClickId: a.clickId,
          attributionReason: a.reason,
          attributionLevel: a.level,
          eventId: randomUUID(),
          paymentRef: `mock_${randomUUID().slice(0, 8)}`,
          idempotencyKey: input.key,
          createdAt: now,
          ...tag,
        })
        .onConflictDoNothing({ target: orders.idempotencyKey })
        .returning();
      if (!row) throw new Replay(); // a concurrent submit with the same key won: undo this attempt entirely
      let status: string | null = null;
      if (customer) {
        const count = customer.paidOrdersCount + 1;
        status = statusFor(count);
        await tx
          .update(customers)
          .set({ paidOrdersCount: count, firstOrderAt: customer.firstOrderAt ?? now, status })
          .where(eq(customers.id, customer.id));
      }
      if (coupon && couponCode) await tx.insert(couponAttempts).values(attemptRow(couponCode, email, customer?.status ?? null, coupon, market.currency, cart?.id ?? null, row.id, now, tag));
      await tx.insert(events).values({ ts: now, type: "order", visitorId, payload: { orderId: row.id, attribution: a satisfies Attribution }, ...tag });
      await onOrderPaid(tx, { order: row, market, emailNorm: email, origin: deps.origin, simRunId: deps.simRunId, now });
      return { ...toResult(row), coupon, customerStatus: status };
    });
  } catch (e) {
    if (!(e instanceof Replay)) throw e;
    const [again] = await deps.db.select().from(orders).where(eq(orders.idempotencyKey, input.key));
    return again ? { ...toResult(again), replayed: true } : { error: "order conflict" };
  }
}

function attemptRow(
  code: string,
  email: string | null,
  status: string | null,
  c: CouponOutcome,
  currency: string,
  cartId: string | null,
  orderId: string | null,
  now: Date,
  tag: { origin: Deps["origin"]; simRunId?: string },
): typeof couponAttempts.$inferInsert {
  return {
    code,
    emailNorm: email ?? "",
    customerStatus: status ?? "anonymous",
    accepted: c.accepted,
    reason: c.reason,
    discountMinor: c.discountMinor,
    currency,
    cartId,
    orderId,
    attemptedAt: now,
    ...tag,
  };
}

const toResult = (o: typeof orders.$inferSelect): OrderResult => ({
  orderId: o.id,
  totalMinor: o.totalMinor,
  discountMinor: o.discountMinor,
  currency: o.currency,
  attribution: { clickId: o.attributedClickId, reason: o.attributionReason, level: o.attributionLevel },
  coupon: o.coupon ? { accepted: true, reason: "ok", discountMinor: o.discountMinor } : null,
  customerStatus: null,
});
