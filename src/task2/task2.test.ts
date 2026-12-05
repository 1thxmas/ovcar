import { describe, expect, it } from "vitest";
import { eq, like, sql } from "drizzle-orm";
import { couponAttempts, customers, outbox } from "@/db/schema";
import { lintCopy } from "@/landers/lint";
import { handleTask2Overview, handleTask2Run, type Task2Overview } from "@/http/task2";
import { SHOP, synthDeps, testDb } from "../../tests/helpers";
import { readEmailCopy, renderEmail } from "./email";
import { resetTask2, runTask2, type Task2View } from "./scenario";
import { task2Coupon, task2Market } from "./world";

describe("Task 2 email", () => {
  it("copy holds no price literal or claim; tokens resolve; the coupon block shows only to prospects", async () => {
    const db = await testDb();
    const market = await task2Market(db);
    const coupon = await task2Coupon(db);
    const copy = readEmailCopy(market.locale);
    const own = /\{\{(first_name|coupon:code|coupon:value)\}\}/g;
    for (const s of [copy.subject, copy.preheader, copy.greeting, ...copy.body, copy.coupon, copy.cta]) expect(lintCopy(s.replace(own, ""), market.locale)).toEqual([]);
    const ctx = { locale: market.locale, currency: market.currency as "EUR", priceOf: () => 3490, coupon, mode: "fenced" as const };
    const p = renderEmail({ email: "a@x.example", firstName: "A", properties: { customer_status: "prospect" } }, ctx);
    const r = renderEmail({ email: "b@x.example", firstName: "B", properties: { customer_status: "rebuyer" } }, ctx);
    expect(p.coupon?.code).toBe(coupon.code);
    expect(r.coupon).toBeNull();
    expect(renderEmail({ email: "b@x.example", firstName: "B", properties: { customer_status: "rebuyer" } }, { ...ctx, mode: "hand" }).coupon).not.toBeNull();
    expect(JSON.stringify([p, r])).not.toMatch(/\{\{|\}\}/);
  });
});

describe("Task 2 scenario", () => {
  it("fenced: rebuyer rejected, prospect flips and leaves the segment, second try rejected; by hand the T1 buyer redeems", async () => {
    const db = await testDb();
    const v = await runTask2(db);
    expect(v.segment).toMatchObject({ createdOnFirstCall: false, createdOnSecondCall: false }); // the seed created it
    expect(v.emails.prospect.coupon).not.toBeNull();
    expect(v.emails.rebuyer.coupon).toBeNull();
    expect(v.emails.prospect.paragraphs.join(" ")).toMatch(/\d+,\d{2}\s€/); // the price token resolved at render
    expect(v.buyers.map((b) => [b.id, b.statusAtT0])).toEqual([
      ["lena", "prospect"],
      ["jonas", "rebuyer"],
      ["mia", "prospect"],
      ["paul", "first_time"],
    ]);
    expect(v.t1Order.statusAfter).toBe("first_time");

    const by = (id: string, t: string) => v.attempts.find((a) => a.buyerId === id && a.t === t)!;
    expect(by("jonas", "T2")).toMatchObject({ statusBefore: "rebuyer", fenced: { accepted: false, reason: "not_new_customer", orderId: null }, hand: { accepted: true } });
    expect(by("paul", "T2")).toMatchObject({ statusBefore: "first_time", fenced: { accepted: false, reason: "not_new_customer" }, hand: { accepted: true } });
    expect(by("mia", "T2")).toMatchObject({ statusBefore: "first_time", fenced: { accepted: false, reason: "not_new_customer" }, hand: { accepted: true } });
    expect(v.hand.t1BuyerRedeems).toBe(true);
    expect(v.hand.csv.text.split("\n")).toEqual(["email,first_name,customer_status", "Lena.Berger@kunden.example,Lena,prospect", "mia.schulz@kunden.example,Mia,prospect"]);
    expect(v.hand.emails.every((e) => e.coupon)).toBe(true);

    expect(by("lena", "T3").fenced).toMatchObject({ accepted: true, reason: "ok" });
    expect(v.prospectFlip).toMatchObject({ statusBefore: "prospect", statusAfter: "first_time", inSegmentBefore: true, inSegmentAfter: false, profileAfter: { customer_status: "first_time", paid_orders_count: 1 } });
    expect(v.prospectFlip.discountMinor).toBeGreaterThan(0);
    expect(by("lena", "T4")).toMatchObject({ statusBefore: "first_time", fenced: { accepted: false, reason: "not_new_customer" }, hand: { accepted: true } });
    expect(v.hand.redemptions).toBe(v.attempts.length);
    expect(v.hand.discountCostMinor).toBe(v.attempts.length * v.prospectFlip.discountMinor);
    expect(v.outbox.length).toBeGreaterThan(0);
    expect(v.outbox.every((r) => r.status === "sent")).toBe(true);

    // the hand arm writes nothing: one persisted attempt per fenced attempt, no more
    const persisted = await db.select().from(couponAttempts).where(eq(couponAttempts.simRunId, v.runId));
    expect(persisted).toHaveLength(v.attempts.length);
    expect(persisted.filter((a) => a.accepted)).toHaveLength(1);

    // the report reads seed rows only, whatever this run did
    expect(v.report.redemptions).toBeGreaterThan(0);
    expect(v.report.blockedAttempts).toBeGreaterThan(0);
    expect(v.report.byHand.discountCostMinor).toBe(v.report.discountCostMinor + v.report.blockedWouldHaveCostMinor);
    expect((await runTask2(db)).report).toEqual(v.report);
  });

  it("reset removes run rows and leaves the seed", async () => {
    const db = await testDb();
    await runTask2(db);
    const seedCustomers = async () => (await db.select({ n: sql<number>`count(*)::int` }).from(customers).where(eq(customers.origin, "seed")))[0]?.n;
    const before = await seedCustomers();
    await resetTask2(db);
    expect(await db.select().from(outbox).where(like(outbox.simRunId, "t2-%"))).toEqual([]);
    expect(await db.select().from(customers).where(like(customers.emailNorm, "%@t2-%"))).toEqual([]);
    expect(await seedCustomers()).toBe(before);
  });

  it("the HTTP routes serve the view and the report", async () => {
    const db = await testDb();
    const { deps } = synthDeps(db, "test-t2-http");
    const res = await handleTask2Run(new Request(`${SHOP}/api/task2`, { method: "POST" }), deps, {});
    expect(res.status).toBe(200);
    expect(((await res.json()) as Task2View).prospectFlip.inSegmentAfter).toBe(false);
    const rep = (await (await handleTask2Overview(new Request(`${SHOP}/api/task2`), deps, {})).json()) as Task2Overview;
    expect(rep.report.redemptions).toBeGreaterThan(0);
    expect(rep.buyers.map((b) => b.id)).toEqual(["lena", "jonas", "mia", "paul"]);
  });
});
