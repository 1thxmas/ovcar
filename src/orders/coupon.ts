import type { coupons } from "@/db/schema";

export type Coupon = typeof coupons.$inferSelect;
export type CustomerStatus = "prospect" | "first_time" | "rebuyer";
export type CouponReason = "ok" | "not_new_customer" | "unknown_code" | "expired" | "no_identity";
export interface CouponOutcome {
  accepted: boolean;
  reason: CouponReason;
  /** Granted when accepted; what it would have cost when blocked (0 when the code is unknown). */
  discountMinor: number;
}

/** Fenced: the rule is enforced. By hand: any valid code works, whoever types it (brief §8 Task 2). */
export type CouponMode = "fenced" | "hand";

/** Status follows paid orders only, and a refund does not lower the count (a refunded-only buyer is a customer). */
export const statusFor = (paidOrdersCount: number): CustomerStatus =>
  paidOrdersCount <= 0 ? "prospect" : paidOrdersCount === 1 ? "first_time" : "rebuyer";

/** Discount on a subtotal in minor units: percent in basis points (rounded half up), or fixed; never above the subtotal. */
export function discountOf(c: Pick<Coupon, "type" | "valueBp" | "valueMinor">, subtotalMinor: number): number {
  if (c.type === "percent") return Math.min(subtotalMinor, Math.floor((subtotalMinor * (c.valueBp ?? 0) + 5_000) / 10_000));
  return Math.min(subtotalMinor, c.valueMinor ?? 0);
}

/**
 * Pure: may this buyer use this code now? The fenced checkout and the by-hand arm both call it, so the
 * hand arm really runs the same code with the rule switched off.
 */
export function evaluateCoupon(
  coupon: Coupon | undefined,
  buyer: { status: string; paidOrdersCount: number } | null,
  subtotalMinor: number,
  now: Date,
  mode: CouponMode = "fenced",
): CouponOutcome {
  if (!coupon) return { accepted: false, reason: "unknown_code", discountMinor: 0 };
  const discountMinor = discountOf(coupon, subtotalMinor);
  if (now < coupon.validFrom || (coupon.validTo && now >= coupon.validTo)) return { accepted: false, reason: "expired", discountMinor };
  if (mode === "fenced" && coupon.rule === "new_customer_only") {
    if (!buyer) return { accepted: false, reason: "no_identity", discountMinor };
    if (buyer.paidOrdersCount > 0 || buyer.status !== "prospect") return { accepted: false, reason: "not_new_customer", discountMinor };
  }
  return { accepted: true, reason: "ok", discountMinor };
}
