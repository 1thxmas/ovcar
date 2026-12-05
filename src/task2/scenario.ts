import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { carts, couponAttempts, customers, events, mockVendor, orders, outbox } from "@/db/schema";
import { DAY, HOUR, VirtualClock } from "@/domain/clock";
import type { Currency } from "@/domain/money";
import type { Deps } from "@/http/deps";
import { currentPrices } from "@/landers/load";
import { demoBuyers, type DemoBuyer } from "@/orders/buyers";
import { evaluateCoupon, type CouponReason, type CustomerStatus } from "@/orders/coupon";
import { SEED_EPOCH } from "@/seed/world";
import { KlaviyoClient } from "@/vendors/klaviyo/client";
import { drainKlaviyo } from "@/vendors/klaviyo/drain";
import { klaviyoFetcher } from "@/vendors/klaviyo/mock";
import { PROSPECT_SEGMENT, STATUS_PROPERTY } from "@/vendors/klaviyo/payloads";
import { COUPON_CONDITION, couponValueLabel, renderEmail, type RenderedEmail } from "./email";
import { task2Report, type Task2Report } from "./report";
import { buyerEmail, order, replayBuyer, task2Coupon, task2Market, TASK2_PACK, TASK2_PRODUCT, TASK2_SEED_RUN } from "./world";

export type BuyerRole = DemoBuyer["role"];
export type Moment = "T0" | "T1" | "T2" | "T3" | "T4";

export interface CouponDecision {
  accepted: boolean;
  reason: CouponReason;
  /** Granted, or what it would have cost when blocked. Minor units of the view's currency. */
  discountMinor: number;
}

export interface Task2Attempt {
  t: Moment;
  at: string;
  buyerId: string;
  role: BuyerRole;
  statusBefore: CustomerStatus;
  /** The fenced checkout, persisted: the decision taken inside the order transaction. */
  fenced: CouponDecision & { orderId: string | null };
  /** The same attempt by hand (any valid code works), computed and never persisted. */
  hand: CouponDecision;
}

export interface Task2View {
  runId: string;
  market: { code: string; locale: string; currency: Currency };
  coupon: { code: string; rule: string; valueLabel: string };
  /** The moments of the story, in virtual time. */
  moments: Record<Moment, string>;
  buyers: { id: string; role: BuyerRole; firstName: string; email: string; statusAtT0: CustomerStatus }[];
  segment: { id: string; name: string; definition: unknown; createdOnFirstCall: boolean; createdOnSecondCall: boolean };
  /** The Klaviyo template condition around the coupon block. */
  emailCondition: string;
  /** The same campaign email at T2, fenced, for a prospect and a rebuyer side by side. */
  emails: { prospect: RenderedEmail; rebuyer: RenderedEmail };
  /** T1: the buyer who was a prospect in the T0 export pays full price. */
  t1Order: { buyerId: string; orderId: string; statusAfter: CustomerStatus };
  attempts: Task2Attempt[];
  /** T3: the prospect's coupon order flips their status and drops them from the segment. */
  prospectFlip: {
    buyerId: string;
    orderId: string;
    discountMinor: number;
    totalMinor: number;
    statusBefore: CustomerStatus;
    statusAfter: CustomerStatus;
    inSegmentBefore: boolean;
    inSegmentAfter: boolean;
    /** The Klaviyo profile's properties after the outbox drained. */
    profileAfter: Record<string, unknown>;
  };
  /** This run's Klaviyo outbox rows after the last drain. */
  outbox: { kind: string; dedupKey: string; status: string; attempts: number }[];
  hand: {
    /** The list export at T0: who had not bought yet. Stale by T1. */
    csv: { exportedAt: string; text: string; rows: number };
    /** No condition in the template: the coupon is in every email. */
    emails: RenderedEmail[];
    t1BuyerRedeems: boolean;
    redemptions: number;
    discountCostMinor: number;
  };
  /** The campaign report over the seeded rows (reports read seed only). */
  report: Task2Report;
}

/** Run-scoped identity: the fixture buyer, isolated per run so concurrent visitors never share a customer row. */
export const scopeEmail = (emailNorm: string, runId: string) => {
  const at = emailNorm.lastIndexOf("@");
  return `${emailNorm.slice(0, at)}@${runId}.${emailNorm.slice(at + 1)}`;
};

const RUN_PREFIX = "t2-";

function csvExport(rows: { email: string; firstName: string; status: string }[]): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [["email", "first_name", STATUS_PROPERTY], ...rows.map((r) => [r.email, r.firstName, r.status])].map((r) => r.map(q).join(",")).join("\n");
}

/**
 * Task 2, both arms. The fenced arm runs on the real order path, outbox and Klaviyo mock under its own
 * sim run (origin synthetic, virtual clock from the seed epoch); the by-hand arm is computed beside it
 * from the same inputs and never written.
 */
export async function runTask2(db: Db, opts: { runId?: string } = {}): Promise<Task2View> {
  const runId = opts.runId ?? `${RUN_PREFIX}${randomUUID().slice(0, 8)}`;
  const market = await task2Market(db);
  const coupon = await task2Coupon(db);
  const currency = market.currency as Currency;
  const t0 = new Date(SEED_EPOCH.getTime() + HOUR);
  const clock = new VirtualClock(t0);
  const deps: Deps = { db, clock, secret: "task2", shopOrigin: "", checkoutOrigin: "", origin: "synthetic", simRunId: runId };
  const moments = {} as Record<Moment, string>;
  const mark = (t: Moment) => (moments[t] = clock.now().toISOString());

  const buyers = demoBuyers();
  const role = (r: BuyerRole) => {
    const b = buyers.find((x) => x.role === r);
    if (!b) throw new Error(`fixtures/task2/buyers.json has no ${r}`);
    return b;
  };
  const email = (b: DemoBuyer) => scopeEmail(buyerEmail(b), runId);
  const customer = async (b: DemoBuyer) => {
    const [c] = await db.select().from(customers).where(eq(customers.emailNorm, email(b)));
    if (!c) throw new Error(`no customer row for ${b.id}`);
    return c;
  };
  const drain = () => drainKlaviyo(deps, { simRunId: runId });
  const [price] = (await currentPrices(db, market.code, TASK2_PRODUCT, t0)).filter((p) => p.pack === TASK2_PACK);
  if (!price) throw new Error("no price for the Task 2 product");
  const priceOf = (p: string, pk: number) => (p === TASK2_PRODUCT && pk === TASK2_PACK ? price.minor : undefined);

  // Before T0: every demo buyer reaches their fixture state through real orders.
  for (const b of buyers) await replayBuyer(deps, market, b, email(b), new Date(t0.getTime() - 60 * DAY), t0);
  const client = new KlaviyoClient(klaviyoFetcher(deps));
  const seg1 = await client.ensureSegment(PROSPECT_SEGMENT);
  const seg2 = await client.ensureSegment(PROSPECT_SEGMENT);
  await drain();

  // T0: the by-hand list export.
  mark("T0");
  const atT0 = await Promise.all(buyers.map(async (b) => ({ b, c: await customer(b) })));
  const csvRows = atT0.filter((x) => x.c.status === "prospect").map((x) => ({ email: x.b.email, firstName: x.b.firstName, status: x.c.status }));

  // T1: the buyer who is in that export pays full price.
  clock.advance(DAY);
  mark("T1");
  const t1Buyer = role("t1_buyer");
  const t1 = await order(deps, market, email(t1Buyer), { key: `${runId}:t1` });
  if (!("orderId" in t1)) throw new Error(`T1 order failed: ${t1.error}`);
  await drain();

  // T2: the campaign email, fenced and by hand; coupon attempts from everyone who is not new.
  clock.advance(DAY);
  mark("T2");
  const profiles = new Map((await client.profiles(buyers.map(email))).map((p) => [p.email, p]));
  const render = (b: DemoBuyer, mode: "fenced" | "hand") =>
    ({ ...renderEmail({ email: email(b), firstName: b.firstName, properties: profiles.get(email(b))?.properties ?? {} }, { locale: market.locale, currency, priceOf, coupon, mode }), to: b.email });
  const prospect = role("prospect");
  const emails = { prospect: render(prospect, "fenced"), rebuyer: render(role("rebuyer"), "fenced") };
  const handEmails = buyers.map((b) => render(b, "hand"));

  const attempts: Task2Attempt[] = [];
  const attempt = async (b: DemoBuyer, t: Moment, n: number) => {
    const before = await customer(b);
    const r = await order(deps, market, email(b), { key: `${runId}:${b.id}:c${n}`, coupon: coupon.code });
    if (!("coupon" in r) || !r.coupon) throw new Error(`coupon attempt for ${b.id} failed: ${"error" in r ? r.error : "no decision"}`);
    const hand = evaluateCoupon(coupon, before, price.minor, clock.now(), "hand");
    const a: Task2Attempt = {
      t,
      at: clock.now().toISOString(),
      buyerId: b.id,
      role: b.role,
      statusBefore: before.status as CustomerStatus,
      fenced: { ...r.coupon, orderId: "orderId" in r ? r.orderId : null },
      hand,
    };
    attempts.push(a);
    return { a, r };
  };
  await attempt(role("rebuyer"), "T2", 1);
  await attempt(role("refunded_only"), "T2", 1);
  clock.advance(HOUR);
  const t1Try = await attempt(t1Buyer, "T2", 1);
  const inSegmentBefore = (await client.segmentMembers(seg1.id, [email(prospect)])).length === 1;

  // T3: the prospect redeems; the order flips the status and the outbox carries it to Klaviyo.
  clock.advance(DAY);
  mark("T3");
  const flip = await attempt(prospect, "T3", 1);
  if (!("orderId" in flip.r)) throw new Error("prospect coupon order was not placed");
  await drain();
  const inSegmentAfter = (await client.segmentMembers(seg1.id, [email(prospect)])).length === 1;
  const [profileAfter] = await client.profiles([email(prospect)]);

  // T4: the same prospect tries again.
  clock.advance(HOUR);
  mark("T4");
  await attempt(prospect, "T4", 2);
  await drain();

  const box = await db
    .select({ kind: outbox.kind, dedupKey: outbox.dedupKey, status: outbox.status, attempts: outbox.attempts })
    .from(outbox)
    .where(and(eq(outbox.destination, "klaviyo"), eq(outbox.simRunId, runId)))
    .orderBy(asc(outbox.createdAt), asc(outbox.dedupKey));
  const handAccepted = attempts.filter((a) => a.hand.accepted);

  return {
    runId,
    market: { code: market.code, locale: market.locale, currency },
    coupon: { code: coupon.code, rule: coupon.rule, valueLabel: couponValueLabel(coupon, currency, market.locale) },
    moments,
    buyers: atT0.map(({ b, c }) => ({ id: b.id, role: b.role, firstName: b.firstName, email: b.email, statusAtT0: c.status as CustomerStatus })),
    segment: { id: seg1.id, name: PROSPECT_SEGMENT.name, definition: PROSPECT_SEGMENT.definition, createdOnFirstCall: seg1.created, createdOnSecondCall: seg2.created },
    emailCondition: COUPON_CONDITION,
    emails,
    t1Order: { buyerId: t1Buyer.id, orderId: t1.orderId, statusAfter: (t1.customerStatus ?? "first_time") as CustomerStatus },
    attempts,
    prospectFlip: {
      buyerId: prospect.id,
      orderId: flip.r.orderId,
      discountMinor: flip.r.discountMinor,
      totalMinor: flip.r.totalMinor,
      statusBefore: flip.a.statusBefore,
      statusAfter: (flip.r.customerStatus ?? "first_time") as CustomerStatus,
      inSegmentBefore,
      inSegmentAfter,
      profileAfter: profileAfter?.properties ?? {},
    },
    outbox: box,
    hand: {
      csv: { exportedAt: moments.T0, text: csvExport(csvRows), rows: csvRows.length },
      emails: handEmails,
      t1BuyerRedeems: t1Try.a.hand.accepted,
      redemptions: handAccepted.length,
      discountCostMinor: handAccepted.reduce((s, a) => s + a.hand.discountMinor, 0),
    },
    report: await task2Report(db, { origin: "seed", simRunId: TASK2_SEED_RUN, code: coupon.code, currency, since: coupon.validFrom }),
  };
}

/** "Ponastavi in ponovi": drop every Task 2 run's rows. Runs are isolated, so this is housekeeping, not a precondition. */
export async function resetTask2(db: Db): Promise<void> {
  const run = like(orders.simRunId, `${RUN_PREFIX}%`);
  await db.transaction(async (tx) => {
    const emails = (await tx.select({ e: customers.emailNorm }).from(customers).where(sql`${customers.emailNorm} LIKE ${`%@${RUN_PREFIX}%`}`)).map((r) => r.e);
    await tx.delete(couponAttempts).where(like(couponAttempts.simRunId, `${RUN_PREFIX}%`));
    await tx.delete(carts).where(like(carts.simRunId, `${RUN_PREFIX}%`));
    await tx.delete(outbox).where(like(outbox.simRunId, `${RUN_PREFIX}%`));
    await tx.delete(events).where(like(events.simRunId, `${RUN_PREFIX}%`));
    await tx.delete(orders).where(run);
    if (emails.length) {
      await tx.delete(customers).where(inArray(customers.emailNorm, emails));
      await tx.delete(mockVendor).where(and(eq(mockVendor.vendor, "klaviyo"), eq(mockVendor.kind, "profile"), inArray(mockVendor.key, emails)));
    }
    await tx.delete(mockVendor).where(and(eq(mockVendor.vendor, "klaviyo"), eq(mockVendor.kind, "event"), sql`${mockVendor.value}->'profile'->'data'->'attributes'->>'email' LIKE ${`%@${RUN_PREFIX}%`}`));
  });
}
