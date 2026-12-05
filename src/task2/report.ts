import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { couponAttempts, customers, orders } from "@/db/schema";
import type { Origin } from "@/http/deps";

export interface Task2Report {
  code: string;
  currency: string;
  /** Accepted attempts that became paid orders. */
  redemptions: number;
  /** Buyers whose first paid order falls in the coupon window, with or without the coupon. */
  newCustomers: number;
  discountCostMinor: number;
  /** Attempts the rule stopped (not a new customer, or no buyer identity). */
  blockedAttempts: number;
  /** What the blocked attempts would have cost: by hand, every one of them redeems. */
  blockedWouldHaveCostMinor: number;
  byHand: { redemptions: number; discountCostMinor: number };
}

/** The small Task 2 report over one scope (the screen reads origin seed, PLAN invariant). Integer minor units throughout. */
export async function task2Report(
  db: Db,
  scope: { origin: Origin; simRunId?: string; code: string; currency: string; since: Date },
): Promise<Task2Report> {
  const inScope = and(
    eq(couponAttempts.origin, scope.origin),
    scope.simRunId ? eq(couponAttempts.simRunId, scope.simRunId) : undefined,
    eq(couponAttempts.code, scope.code),
    eq(couponAttempts.currency, scope.currency),
    gte(couponAttempts.attemptedAt, scope.since),
  );
  const [a] = await db
    .select({
      redemptions: sql<number>`count(*) FILTER (WHERE ${couponAttempts.accepted} AND ${couponAttempts.orderId} IS NOT NULL)::int`,
      cost: sql<number>`coalesce(sum(${couponAttempts.discountMinor}) FILTER (WHERE ${couponAttempts.accepted}), 0)::int`,
      blocked: sql<number>`count(*) FILTER (WHERE ${couponAttempts.reason} IN ('not_new_customer', 'no_identity'))::int`,
      blockedCost: sql<number>`coalesce(sum(${couponAttempts.discountMinor}) FILTER (WHERE ${couponAttempts.reason} IN ('not_new_customer', 'no_identity')), 0)::int`,
    })
    .from(couponAttempts)
    .where(inScope);
  const [n] = await db
    .select({ n: sql<number>`count(DISTINCT ${customers.id})::int` })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(
      and(
        eq(orders.origin, scope.origin),
        scope.simRunId ? eq(orders.simRunId, scope.simRunId) : undefined,
        eq(orders.currency, scope.currency),
        gte(orders.createdAt, scope.since),
        sql`${orders.createdAt} = ${customers.firstOrderAt}`,
      ),
    );
  const redemptions = a?.redemptions ?? 0;
  const cost = a?.cost ?? 0;
  const blocked = a?.blocked ?? 0;
  const blockedCost = a?.blockedCost ?? 0;
  return {
    code: scope.code,
    currency: scope.currency,
    redemptions,
    newCustomers: n?.n ?? 0,
    discountCostMinor: cost,
    blockedAttempts: blocked,
    blockedWouldHaveCostMinor: blockedCost,
    byHand: { redemptions: redemptions + blocked, discountCostMinor: cost + blockedCost },
  };
}
