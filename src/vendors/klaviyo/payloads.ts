import type { customers, markets, orders } from "@/db/schema";
import { minorDigits, type Currency } from "@/domain/money";
import { purchaseValue } from "@/domain/order-value";
import type { KlaviyoRequest } from "./client";

type Customer = typeof customers.$inferSelect;
type Market = typeof markets.$inferSelect;
type Order = typeof orders.$inferSelect;

/** The profile property the segment and the email's conditional block read. */
export const STATUS_PROPERTY = "customer_status";

/** The prospect segment: defined on the property the store keeps current, so a first order drops you out. */
export const PROSPECT_SEGMENT = {
  name: "Prospects (customer_status = prospect)",
  definition: {
    condition_groups: [
      {
        conditions: [
          { type: "profile-property", property: `properties['${STATUS_PROPERTY}']`, filter: { type: "string", operator: "equals", value: "prospect" } },
        ],
      },
    ],
  },
};

/**
 * Klaviyo's `value` is a JSON number. Built from integer minor units through an exact decimal string,
 * never by arithmetic on a float; the integer travels alongside as `value_minor`.
 */
export function wireDecimal(minor: number, currency: Currency): number {
  const d = minorDigits(currency);
  const sign = minor < 0 ? "-" : "";
  const abs = String(Math.abs(minor)).padStart(d + 1, "0");
  return Number(`${sign}${abs.slice(0, -d)}.${abs.slice(-d)}`);
}

/** POST /api/profile-import: create or update by email, with the three properties the store owns. */
export function profileImport(c: Customer, market: Pick<Market, "code" | "locale">): KlaviyoRequest {
  return {
    method: "POST",
    path: "/api/profile-import",
    body: {
      data: {
        type: "profile",
        attributes: {
          email: c.emailNorm,
          locale: market.locale,
          properties: {
            [STATUS_PROPERTY]: c.status,
            paid_orders_count: c.paidOrdersCount,
            first_order_at: c.firstOrderAt?.toISOString() ?? null,
            market: market.code,
          },
        },
      },
    },
  };
}

/** POST /api/events: Placed Order, unique_id = order id (Klaviyo dedups on it), value = purchaseValue(). */
export function placedOrder(o: Order, email: string): KlaviyoRequest {
  const valueMinor = purchaseValue(o);
  return {
    method: "POST",
    path: "/api/events",
    body: {
      data: {
        type: "event",
        attributes: {
          properties: {
            order_id: o.id,
            product_code: o.productCode,
            pack: o.pack,
            coupon: o.coupon,
            discount_minor: o.discountMinor,
            value_minor: valueMinor,
            market: o.marketCode,
          },
          metric: { data: { type: "metric", attributes: { name: "Placed Order" } } },
          profile: { data: { type: "profile", attributes: { email } } },
          value: wireDecimal(valueMinor, o.currency as Currency),
          value_currency: o.currency,
          unique_id: o.id,
          time: o.createdAt.toISOString(),
        },
      },
    },
  };
}
